import logo from "@/assets/engezny-logo.png";

export function Logo({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <img
      src={logo}
      alt="Quickley"
      width={512}
      height={512}
      loading="lazy"
      className={`${className} object-contain`}
    />
  );
}