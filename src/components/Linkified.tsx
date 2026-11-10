import { linkify } from "@/lib/text/linkify";

/** Renders plain text with clickable URLs and phone numbers, preserving line breaks. */
export function Linkified({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-wrap break-words ${className}`}>
      {linkify(text).map((s, i) =>
        s.kind === "text" ? (
          <span key={i}>{s.text}</span>
        ) : (
          <a
            key={i}
            href={s.href}
            className="text-blue-700 underline underline-offset-2 hover:text-blue-900"
            {...(s.kind === "url" ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
          >
            {s.text}
          </a>
        ),
      )}
    </p>
  );
}
