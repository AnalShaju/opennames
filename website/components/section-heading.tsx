export function SectionHeading({ label, title, accent }: { label: string; title: string; accent: string }) {
  return (
    <>
      <p className="status-dot">{label}</p>
      <h2 className="mt-3.5 text-[48px] font-medium leading-[1.05] tracking-[-.04em] upto-690:text-[clamp(28px,8vw,44px)]">
        {title} <span className="block text-light">{accent}</span>
      </h2>
    </>
  );
}
