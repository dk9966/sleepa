import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link className="brand" href={href}>
      <span aria-hidden className="brand__mark">
        S
      </span>
      Sleepa
    </Link>
  );
}
