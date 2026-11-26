import { useState } from "react";

export interface FaqItem {
  q: string;
  a: string;
}

export default function Faq({ items, startOpen = false }: { items: FaqItem[]; startOpen?: boolean }) {
  const [open, setOpen] = useState<number | null>(startOpen ? 0 : null);

  return (
    <div className="faq">
      {items.map((item, i) => (
        <div key={item.q} className={`faq__item ${open === i ? "is-open" : ""}`}>
          <button
            className="faq__q"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
          >
            {item.q}
            <span className="faq__sign">{open === i ? "✕" : "+"}</span>
          </button>
          <div className="faq__a">
            <p style={{ margin: 0 }}>{item.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
