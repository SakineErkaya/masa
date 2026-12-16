import "react";

// Lets style={{ "--name": value }} type-check; React passes custom properties through as they are
declare module "react" {
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined;
  }
}
