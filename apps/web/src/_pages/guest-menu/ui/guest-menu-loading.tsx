import { Plate } from "./plate";
import styles from "./turntable.module.css";

// The same stage with one empty plate on it, so the menu fills in without anything moving
export function GuestMenuLoading() {
  return (
    <main
      className={styles.screen}
      style={{ backgroundColor: "var(--primary)" }}
      role="status"
      aria-label="Menü yükleniyor"
    >
      {/* Same height as the restaurant name */}
      <div className="h-11 shrink-0" />
      <div className={styles.area}>
        <div className={styles.stage}>
          <div className={styles.text} />
          <div className={styles.slot}>
            <div className={styles.disc} />
            <div className={styles.plate} style={{ "--i": 0 }}>
              <Plate image={null} size="large" className="motion-safe:animate-pulse" />
            </div>
          </div>
        </div>
      </div>
      <div className={styles.dock} />
    </main>
  );
}
