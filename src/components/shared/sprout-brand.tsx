import Image from 'next/image';
import Link from 'next/link';

interface SproutBrandProps {
  href?: string;
}

export function SproutBrand({ href }: SproutBrandProps) {
  const content = (
    <div className="flex items-center gap-2">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft p-1 shadow-xs">
        <Image
          src="/icons/sprout-logo.png"
          alt="Sprout"
          width={32}
          height={32}
          className="h-8 w-8 object-contain"
          priority
        />
      </div>
      <span className="text-xl font-bold tracking-tight text-foreground">Sprout</span>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="inline-flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {content}
      </Link>
    );
  }

  return content;
}
