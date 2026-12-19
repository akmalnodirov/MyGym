import type { ReactNode } from "react";

interface HeroCardProps {
  eyebrow: string;
  title: string;
  meta?: ReactNode;
  action?: { label: string; onClick: () => void };
  icon?: ReactNode;
}

/** The large card that leads a screen: what to do now, and the one button that does it. */
export function HeroCard({ eyebrow, title, meta, action, icon }: HeroCardProps) {
  return (
    <section className="hero-card">
      <div className="hero-card__top">
        <div className="hero-card__text">
          <p className="hero-card__eyebrow">{eyebrow}</p>
          <h2 className="hero-card__title">{title}</h2>
          {meta === undefined ? null : <p className="hero-card__meta">{meta}</p>}
        </div>
        {icon === undefined ? null : <span className="hero-card__icon">{icon}</span>}
      </div>
      {action === undefined ? null : (
        <button type="button" className="button button--filled button--block" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}
