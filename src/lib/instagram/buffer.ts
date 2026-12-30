/**
 * Buffer API istemcisi (https://developers.buffer.com).
 * Instagram hesabı Buffer'a doğrudan Instagram girişiyle bağlanır; Meta
 * uygulaması ya da Facebook sayfası gerekmez.
 *
 * Gerekli ortam değişkeni: BUFFER_API_KEY (izinler: hesap, kanal ve gönderi
 * okuma, gönderi yazma, assets:write).
 * Birden fazla Instagram hesabı bağlıysa: BUFFER_CHANNEL_ID.
 * LinkedIn şirket sayfası da aynı Buffer hesabına bağlıdır.
 */

const API_URL = "https://api.buffer.com";
const UPLOAD_URL = "https://uploads.buffer.com/uploads";

export type SharedPost = { text: string; createdAt: string };

export type BufferChannel = {
  id: string;
  name: string;
  organizationId: string;
};

function authHeader() {
  const key = process.env.BUFFER_API_KEY;
  if (!key) throw new Error("BUFFER_API_KEY tanımlı değil");
  return { Authorization: `Bearer ${key}` };
}

async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.text();
  let json: { data?: T; errors?: { message: string }[] };
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error(`Buffer API: HTTP ${response.status} ${body.slice(0, 200)}`);
  }
  if (!response.ok || json.errors?.length || !json.data) {
    const detail = json.errors?.map((error) => error.message).join("; ");
    throw new Error(`Buffer API: HTTP ${response.status} ${detail ?? body.slice(0, 200)}`);
  }
  return json.data;
}

async function listChannels() {
  const { account } = await graphql<{ account: { organizations: { id: string }[] } }>(
    `query { account { organizations { id } } }`,
  );

  const channels = await Promise.all(
    account.organizations.map(async ({ id }) => {
      const { channels } = await graphql<{
        channels: {
          id: string;
          name: string;
          service: string;
          type: string;
          isDisconnected: boolean;
          isLocked: boolean;
        }[];
      }>(
        `query Channels($id: OrganizationId!) {
          channels(input: { organizationId: $id }) {
            id name service type isDisconnected isLocked
          }
        }`,
        { id },
      );
      return channels.map((channel) => ({ ...channel, organizationId: id }));
    }),
  );

  return channels.flat();
}

/** Bağlı Instagram kanalı. Belirsizlik varsa yanlış hesaba göndermek yerine hata verir. */
export async function findInstagramChannel(): Promise<BufferChannel> {
  const wanted = process.env.BUFFER_CHANNEL_ID;
  const matches = (await listChannels())
    .filter((c) => c.service === "instagram" && (!wanted || c.id === wanted));

  if (matches.length === 0) throw new Error("Buffer'da bağlı Instagram hesabı yok");
  if (matches.length > 1) {
    throw new Error(
      `Birden fazla Instagram hesabı var, BUFFER_CHANNEL_ID tanımlayın: ${matches
        .map((c) => `${c.name}=${c.id}`)
        .join(", ")}`,
    );
  }

  const channel = matches[0];
  if (channel.isDisconnected || channel.isLocked) {
    throw new Error(`${channel.name} hesabının Buffer bağlantısı kopmuş, yeniden bağlayın`);
  }
  if (channel.type === "profile") {
    throw new Error(`${channel.name} kişisel hesap; otomatik paylaşım için işletme hesabı gerekir`);
  }
  return { id: channel.id, name: channel.name, organizationId: channel.organizationId };
}

/** Bağlı LinkedIn şirket sayfası. Kişisel profile hiçbir zaman gönderilmez. */
export async function findLinkedinPage(): Promise<BufferChannel> {
  const linkedin = (await listChannels()).filter((c) => c.service === "linkedin");
  const pages = linkedin.filter((c) => c.type === "page" || c.type === "business");
  if (pages.length !== 1) {
    const found = linkedin.map((c) => `${c.name} (${c.type})`).join(", ") || "yok";
    throw new Error(`Buffer'da tek bir LinkedIn şirket sayfası bağlı olmalı; bağlı olanlar: ${found}`);
  }
  const page = pages[0];
  if (page.isDisconnected || page.isLocked) {
    throw new Error(`${page.name} sayfasının Buffer bağlantısı kopmuş, yeniden bağlayın`);
  }
  return { id: page.id, name: page.name, organizationId: page.organizationId };
}

/** `since` tarihinden beri oluşturulan tüm gönderiler (hatalılar dahil). */
export async function listSharedPosts(channel: BufferChannel, since: Date): Promise<SharedPost[]> {
  const shared: SharedPost[] = [];
  let after: string | null = null;

  do {
    const data: {
      posts: {
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
        edges: { node: SharedPost }[] | null;
      };
    } = await graphql(
      `query Posts($after: String, $input: PostsInput!) {
        posts(after: $after, first: 100, input: $input) {
          pageInfo { endCursor hasNextPage }
          edges { node { text createdAt } }
        }
      }`,
      {
        after,
        input: {
          organizationId: channel.organizationId,
          filter: { channelIds: [channel.id], createdAt: { start: since.toISOString() } },
        },
      },
    );
    shared.push(...(data.posts.edges ?? []).map((edge) => edge.node));
    after = data.posts.pageInfo.hasNextPage ? data.posts.pageInfo.endCursor : null;
  } while (after);

  return shared;
}

/** `since` tarihinden beri paylaşılan gönderi sayısı; reels, hikâye ve hatalılar sayılmaz. */
export async function countFeedPosts(channel: BufferChannel, since: Date): Promise<number> {
  let count = 0;
  let after: string | null = null;

  do {
    const data: {
      posts: {
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
        edges: { node: { status: PostDelivery["status"]; metadata: { type?: string } | null } }[] | null;
      };
    } = await graphql(
      `query FeedPosts($after: String, $input: PostsInput!) {
        posts(after: $after, first: 100, input: $input) {
          pageInfo { endCursor hasNextPage }
          edges { node { status metadata { ... on InstagramPostMetadata { type } } } }
        }
      }`,
      {
        after,
        input: {
          organizationId: channel.organizationId,
          filter: { channelIds: [channel.id], createdAt: { start: since.toISOString() } },
        },
      },
    );
    count += (data.posts.edges ?? []).filter(
      ({ node }) =>
        (node.status === "sent" || node.status === "sending") &&
        node.metadata?.type !== "story" &&
        node.metadata?.type !== "reel",
    ).length;
    after = data.posts.pageInfo.hasNextPage ? data.posts.pageInfo.endCursor : null;
  } while (after);

  return count;
}

export interface PostDelivery {
  id: string;
  text: string;
  status: "draft" | "error" | "needs_approval" | "scheduled" | "sending" | "sent";
  error: { message: string } | null;
  externalLink: string | null;
  /** Yayınlanacağı ya da yayınlandığı an */
  dueAt: string | null;
}

/** Buffer'ın kabul ettiği gönderiler Instagram'a gerçekten ulaştı mı? */
export async function listDeliveries(channel: BufferChannel, since: Date): Promise<PostDelivery[]> {
  const data = await graphql<{ posts: { edges: { node: PostDelivery }[] | null } }>(
    `query Deliveries($input: PostsInput!) {
      posts(first: 100, input: $input) {
        edges { node { id text status error { message } externalLink dueAt } }
      }
    }`,
    {
      input: {
        organizationId: channel.organizationId,
        filter: { channelIds: [channel.id], createdAt: { start: since.toISOString() } },
      },
    },
  );
  return (data.posts.edges ?? []).map((edge) => edge.node);
}

/** Görseli Buffer'a yükler, gönderiye eklenecek asset kimliğini döndürür. */
export function uploadJpeg(channel: BufferChannel, bytes: ArrayBuffer, filename: string) {
  return uploadMedia(channel, bytes, filename, 20_000);
}

/** Görsel, video ya da PDF yükler; türü dosya adının uzantısı belirler. */
export async function uploadMedia(channel: BufferChannel, bytes: ArrayBuffer, filename: string, timeoutMs = 45_000) {
  const b64 = (value: string) => Buffer.from(value).toString("base64");
  const response = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      ...authHeader(),
      "Tus-Resumable": "1.0.0",
      "Content-Type": "application/offset+octet-stream",
      "Upload-Length": String(bytes.byteLength),
      "Upload-Metadata": `filename ${b64(filename)},organizationId ${b64(channel.organizationId)}`,
    },
    body: bytes,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`Buffer yükleme: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
  }
  return ((await response.json()) as { id: string }).id;
}

/** Videoyu Reels olarak hemen yayınlar; kapak karesi `coverMs` anından alınır. */
export function publishReel(channel: BufferChannel, text: string, assetId: string, coverMs: number) {
  return createPost({
    channelId: channel.id,
    text,
    schedulingType: "automatic",
    mode: "shareNow",
    assets: [{ video: { id: assetId, metadata: { thumbnailOffset: coverMs } } }],
    metadata: { instagram: { type: "reel", shouldShareToFeed: true } },
  });
}

/** Gönderiyi ya da hikâyeyi hemen yayınlar. */
export async function publishNow(
  channel: BufferChannel,
  format: "post" | "story",
  text: string,
  assetId: string,
  altText: string,
) {
  return createPost({
    channelId: channel.id,
    text,
    schedulingType: "automatic",
    mode: "shareNow",
    assets: [{ image: { id: assetId, metadata: { altText } } }],
    metadata: { instagram: { type: format, shouldShareToFeed: format === "post" } },
  });
}

/**
 * Kaydırmalı gönderiyi `dueAt` anına kurar, verilmezse hemen yayınlar.
 * Buffer bunu ayrı bir tür değil, çok görselli "post" olarak ister.
 */
export function publishCarousel(
  channel: BufferChannel,
  text: string,
  images: { assetId: string; altText: string }[],
  dueAt?: Date,
) {
  return createPost({
    channelId: channel.id,
    text,
    schedulingType: "automatic",
    ...(dueAt ? { mode: "customScheduled", dueAt: dueAt.toISOString() } : { mode: "shareNow" }),
    assets: images.map(({ assetId, altText }) => ({ image: { id: assetId, metadata: { altText } } })),
    metadata: { instagram: { type: "post", shouldShareToFeed: true } },
  });
}

/** PDF'i LinkedIn'de kaydırılan belge olarak yayınlar; `draft` ise yalnızca Buffer'a taslak kaydeder. */
export function publishDocument(channel: BufferChannel, text: string, assetId: string, title: string, draft = false) {
  return createPost({
    channelId: channel.id,
    text,
    schedulingType: "automatic",
    ...(draft ? { mode: "addToQueue", saveToDraft: true } : { mode: "shareNow" }),
    assets: [{ document: { id: assetId, title } }],
  });
}

async function createPost(input: Record<string, unknown>) {
  const { createPost: result } = await graphql<{
    createPost: { post?: { id: string }; message?: string };
  }>(
    `mutation Create($input: CreatePostInput!) {
      createPost(input: $input) {
        ... on PostActionSuccess { post { id } }
        ... on MutationError { message }
      }
    }`,
    { input },
  );
  if (!result.post) {
    throw new Error(`Buffer gönderiyi kabul etmedi: ${result.message ?? "bilinmeyen hata"}`);
  }
  return result.post.id;
}
