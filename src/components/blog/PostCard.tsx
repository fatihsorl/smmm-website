import Link from "next/link";
import {
  blogCategories,
  formatPostDate,
  type BlogPostMeta,
} from "@/lib/blog";

export default function PostCard({ post }: { post: BlogPostMeta }) {
  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-primary/10 px-2.5 py-1 font-bold text-primary">
          {blogCategories[post.category]}
        </span>
        {post.draft ? (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-800">
            Taslak
          </span>
        ) : null}
      </div>
      <h2 className="mb-2 text-lg font-bold leading-snug text-slate-950 group-hover:text-primary">
        <Link href={`/tr/blog/${post.slug}`}>
          <span aria-hidden className="absolute inset-0" />
          {post.title}
        </Link>
      </h2>
      <p className="mb-5 line-clamp-3 text-sm leading-6 text-slate-600">
        {post.description}
      </p>
      <p className="mt-auto text-xs text-slate-500">
        <time dateTime={post.date}>{formatPostDate(post.date)}</time>
        <span aria-hidden> · </span>
        {post.readingMinutes} dk okuma
      </p>
    </article>
  );
}
