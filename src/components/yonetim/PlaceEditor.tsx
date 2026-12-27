import { useEffect, useRef } from "react";
import { boldLength } from "@/lib/office/cari";

/** Metni {yer} adlarıyla yazıya çevirir. Tarayıcı yeni satırı <br> ya da <div> olarak ekleyebilir. */
function read(node: Node): string {
  return Array.from(node.childNodes).map((child) => {
    if (!(child instanceof HTMLElement)) {
      return child.textContent ?? "";
    }
    if (child.dataset.place) {
      return `{${child.dataset.place}}`;
    }
    if (child.tagName === "BR") {
      return "\n";
    }
    const text = read(child);
    return /^(DIV|P)$/.test(child.tagName) && child.previousSibling ? `\n${text.replace(/\n$/, "")}` : text;
  }).join("").replace(/\u00a0/g, " ");
}

/**
 * Hazır metni doldurulmuş haliyle gösterip yazdırır: {unvan} yerine mükellefin adı görünür.
 * Bu yerler tek parça silinir; bir mükellefin yarım kalan adı herkese gitmez.
 */
export default function PlaceEditor({ label, initial, values, multiline = false, className, onChange }: {
  label: string;
  /** Yalnızca ilk açılışta okunur; değiştirmek için key verin. */
  initial: string;
  values: Record<string, string>;
  multiline?: boolean;
  className: string;
  onChange: (text: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef({ initial, values });

  useEffect(() => {
    const element = box.current;
    if (!element) {
      return;
    }
    const { initial: text, values: places } = start.current;
    const draw = (piece: string) => piece.split(/(\{[^{}]*\})/).map((part) => {
      const place = part.slice(1, -1).trim().toLocaleLowerCase("tr");
      if (!part.startsWith("{") || !places[place]) {
        return document.createTextNode(part);
      }
      const chip = document.createElement("span");
      chip.dataset.place = place;
      chip.contentEditable = "false";
      chip.textContent = places[place];
      chip.className = "rounded bg-[#21579f]/10 px-1 text-[#21579f]";
      return chip;
    });
    const lines = text.split("\n");
    element.replaceChildren(...lines.flatMap((line, index) => {
      const bold = multiline ? boldLength(lines, index) : 0;
      const strong = document.createElement("strong");
      strong.append(...draw(line.slice(0, bold)));
      return [index ? "\n" : "", ...(bold ? [strong] : []), ...draw(line.slice(bold))];
    }));
    const lineBreak = (event: InputEvent) => {
      if (event.inputType === "insertParagraph" || (event.inputType === "insertLineBreak" && !multiline)) {
        event.preventDefault();
        if (multiline) {
          document.execCommand("insertLineBreak");
        }
      }
    };
    element.addEventListener("beforeinput", lineBreak);
    return () => element.removeEventListener("beforeinput", lineBreak);
  }, [multiline]);

  return (
    <div
      ref={box}
      role="textbox"
      aria-label={label}
      aria-multiline={multiline}
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      onInput={(event) => onChange(read(event.currentTarget).trim())}
      onPaste={(event) => {
        // Word ya da Outlook'tan yapıştırılan biçim maile taşınmasın.
        event.preventDefault();
        const text = event.clipboardData.getData("text/plain").replace(/\r/g, "");
        document.execCommand("insertText", false, multiline ? text : text.replace(/\s+/g, " "));
      }}
      onDrop={(event) => event.preventDefault()}
      className={`whitespace-pre-wrap break-words outline-none ${className}`}
    />
  );
}
