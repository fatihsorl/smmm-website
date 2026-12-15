/**
 * Yazıları GitHub API ile doğrudan master dalına commit'ler.
 * Vercel her commit'te siteyi yeniden yayınlar; veritabanı gerekmez.
 *
 * Gerekli ortam değişkeni: GITHUB_TOKEN (yalnızca bu repoya
 * "Contents: Read and write" izni olan fine-grained token).
 */

const REPO = process.env.GITHUB_REPO ?? "fatihsorl/smmm-website";
const BRANCH = process.env.GITHUB_BRANCH ?? "master";
const BLOG_PATH = "content/blog";

function headers() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN tanımlı değil");
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "smmm-website-autoblog",
  };
}

/** Repodaki blog dosyalarının adları (uzantısız). */
export async function listBlogSlugs(): Promise<string[]> {
  const response = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${BLOG_PATH}?ref=${BRANCH}`,
    { headers: headers(), cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(`GitHub blog klasörü okunamadı: HTTP ${response.status}`);
  }
  const files = (await response.json()) as { name: string; type: string }[];
  return files
    .filter((file) => file.type === "file" && file.name.endsWith(".md"))
    .map((file) => file.name.replace(/\.md$/, ""));
}

/** Yazının master'daki güncel markdown'ı; deploy bitmeden de okunabilir. */
export async function readBlogMarkdown(slug: string): Promise<string> {
  const response = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${BLOG_PATH}/${slug}.md?ref=${BRANCH}`,
    { headers: { ...headers(), Accept: "application/vnd.github.raw+json" }, cache: "no-store" },
  );
  if (!response.ok) throw new Error(`GitHub yazısı okunamadı (${slug}): HTTP ${response.status}`);
  return response.text();
}

async function github<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
  const response = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method: init?.method ?? "GET",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub ${init?.method ?? "GET"} ${path} başarısız: HTTP ${response.status} ${detail.slice(0, 300)}`);
  }
  return (await response.json()) as T;
}

/**
 * Birden fazla yazıyı tek commit'te ekler (Git Data API). Böylece her yazı
 * için ayrı bir Vercel deploy'u tetiklenmez.
 */
export async function commitBlogPosts(
  posts: { slug: string; markdown: string }[],
  message: string,
) {
  const ref = await github<{ object: { sha: string } }>(`/git/ref/heads/${BRANCH}`);
  const parent = await github<{ tree: { sha: string } }>(`/git/commits/${ref.object.sha}`);

  const tree = await github<{ sha: string }>("/git/trees", {
    method: "POST",
    body: {
      base_tree: parent.tree.sha,
      tree: posts.map((post) => ({
        path: `${BLOG_PATH}/${post.slug}.md`,
        mode: "100644",
        type: "blob",
        content: post.markdown,
      })),
    },
  });

  const commit = await github<{ sha: string }>("/git/commits", {
    method: "POST",
    body: { message, tree: tree.sha, parents: [ref.object.sha] },
  });

  // force: false → bu arada master ilerlediyse commit reddedilir, üzerine yazılmaz.
  await github(`/git/refs/heads/${BRANCH}`, {
    method: "PATCH",
    body: { sha: commit.sha, force: false },
  });

  return commit.sha;
}
