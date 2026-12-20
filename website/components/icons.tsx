type IconProps = React.SVGProps<SVGSVGElement>;

/** A stroked 24-unit icon. A `className` must set the size, which defaults to 15px. */
function Icon({ className = 'size-3.75', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`flex-none fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round] ${className}`}
      {...props}
    />
  );
}

export function StarIcon(props: IconProps) {
  return <Icon {...props}><path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1Z" /></Icon>;
}

export function CopyIcon(props: IconProps) {
  return <Icon {...props}><path d="M15 4H4v11" /><path d="M9 9h11v11H9z" /></Icon>;
}

export function MenuIcon(props: IconProps) {
  return <Icon {...props}><path d="M3 7h18M3 17h18" /></Icon>;
}

export function PlayPauseIcon({ paused, ...props }: IconProps & { paused: boolean }) {
  return <Icon {...props}><path d={paused ? 'M7 4l12 8-12 8Z' : 'M8 5v14m8-14v14'} /></Icon>;
}

export function ReplayIcon(props: IconProps) {
  return <Icon {...props}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></Icon>;
}

export function WrenchIcon(props: IconProps) {
  return <Icon {...props}><path d="M14 6a5 5 0 0 1 6-1l-3 3 2 2 3-3a5 5 0 0 1-6 6l-8 8-3-3 8-8a5 5 0 0 1 1-4Z" /></Icon>;
}
