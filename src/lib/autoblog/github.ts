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

export async function commitBlogPost(slug: string, markdown: string, message: string) {
  const response = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${BLOG_PATH}/${slug}.md`,
    {
      method: "PUT",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        content: Buffer.from(markdown, "utf8").toString("base64"),
        branch: BRANCH,
      }),
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub commit başarısız: HTTP ${response.status} ${detail.slice(0, 300)}`);
  }
  const data = (await response.json()) as { commit?: { sha?: string } };
  return data.commit?.sha ?? null;
}
