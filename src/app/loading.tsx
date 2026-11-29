import "./homepage-feed.css";

export default function HomeLoading() {
  return (
    <div className="vq-feed" aria-busy="true">
      <div className="vq-feed-loading-status" role="status">
        กำลังโหลดหน้า Feed
      </div>
      <main className="vq-feed-main">
        <section className="vq-feed-primary" aria-hidden="true">
          <div className="vq-feed-heading">
            <div className="vq-feed-skeleton-copy">
              <span className="vq-feed-skeleton vq-feed-skeleton-kicker" />
              <span className="vq-feed-skeleton vq-feed-skeleton-title" />
              <span className="vq-feed-skeleton vq-feed-skeleton-subtitle" />
            </div>
          </div>
          <div className="vq-feed-stream">
            <span className="vq-feed-skeleton vq-feed-skeleton-heading" />
            <span className="vq-feed-skeleton vq-feed-skeleton-content" />
          </div>
        </section>
        <aside className="vq-feed-sidebar" aria-hidden="true">
          <div className="vq-feed-panel">
            <span className="vq-feed-skeleton vq-feed-skeleton-heading" />
            <span className="vq-feed-skeleton vq-feed-skeleton-panel" />
          </div>
          <div className="vq-feed-panel">
            <span className="vq-feed-skeleton vq-feed-skeleton-heading" />
            <span className="vq-feed-skeleton vq-feed-skeleton-panel" />
          </div>
        </aside>
      </main>
    </div>
  );
}
