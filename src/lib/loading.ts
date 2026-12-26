// Helper lazy loading bersama: muat batch berikutnya tanpa navigasi/scroll ke atas,
// tampilkan skeleton di dalam daftar selama menunggu, lalu append item baru di bawah.

export type SkeletonVariant = 'job' | 'table-row';

export interface LazyLoadOptions {
  /** Selector container daftar, mis. '#job-grid'. */
  container: string;
  /** Selector tombol/tautan muat berikutnya, mis. '#load-more'. */
  loadMore: string;
  /** Selector pembungkus tombol agar bisa disembunyikan saat habis. */
  wrapper?: string;
  /** Selector item yang di-append (default '.job-card:not(.skeleton-card)'). */
  itemSelector?: string;
  /** Selector angka jumlah item yang ditampilkan, mis. '#result-count'. */
  countSelector?: string;
  /** Jumlah skeleton yang ditampilkan selama memuat. */
  skeletonCount?: number;
  skeleton?: SkeletonVariant;
}

const SKELETON_HTML: Record<SkeletonVariant, string> = {
  job: `
    <article class="job-card skeleton-card" aria-hidden="true">
      <div class="job-image skeleton"></div>
      <div class="job-main">
        <div class="badges">
          <span class="skeleton skeleton-pill"></span>
          <span class="skeleton skeleton-pill skeleton-pill-sm"></span>
        </div>
        <div class="skeleton skeleton-line skeleton-title"></div>
        <div class="skeleton skeleton-line skeleton-w-45"></div>
        <div class="skeleton skeleton-line skeleton-w-70"></div>
      </div>
      <div class="job-side">
        <div class="skeleton skeleton-rate"></div>
        <div class="skeleton skeleton-btn"></div>
      </div>
    </article>
  `,
  'table-row': `
    <tr class="skeleton-row" aria-hidden="true">
      <td colspan="6"><div class="skeleton skeleton-table-row"></div></td>
    </tr>
  `,
};

export function createSkeleton(variant: SkeletonVariant = 'job'): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = SKELETON_HTML[variant].trim();
  return template.content.firstElementChild as HTMLElement;
}

function setTriggerText(trigger: HTMLElement, text: string): void {
  trigger.textContent = text;
}

export function setupLazyLoadMore(options: LazyLoadOptions): void {
  const container = document.querySelector<HTMLElement>(options.container);
  const trigger = document.querySelector<HTMLElement>(options.loadMore);
  const wrapper = options.wrapper ? document.querySelector<HTMLElement>(options.wrapper) : null;
  if (!container || !trigger) return;

  const itemSelector = options.itemSelector ?? '.job-card:not(.skeleton-card)';
  const skeletonVariant = options.skeleton ?? 'job';
  const skeletonCount = Math.max(1, Math.min(6, options.skeletonCount ?? 3));
  let loading = false;

  const onClick = async (event: Event) => {
    event.preventDefault();
    if (loading) return;

    const anchor = trigger instanceof HTMLAnchorElement ? trigger : null;
    const requestUrl = anchor?.href || trigger.dataset.url || '';
    if (!requestUrl) return;

    loading = true;
    trigger.setAttribute('aria-busy', 'true');
    trigger.classList.add('is-loading');
    if ('disabled' in trigger) (trigger as HTMLButtonElement).disabled = true;
    container.setAttribute('aria-busy', 'true');
    setTriggerText(trigger, 'Memuat...');

    const existingCount = container.querySelectorAll(itemSelector).length;
    const skeletons = Array.from({ length: skeletonCount }, () => createSkeleton(skeletonVariant));
    skeletons.forEach((skeleton) => container.appendChild(skeleton));

    try {
      const res = await fetch(requestUrl, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'text/html', 'X-Requested-With': 'lazy-load' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const fetchedItems = Array.from(
        doc.querySelectorAll<HTMLElement>(`${options.container} ${itemSelector}`),
      );
      const newItems = fetchedItems.slice(existingCount);
      if (newItems.length === 0) throw new Error('Tidak ada item baru.');

      skeletons.forEach((skeleton) => skeleton.remove());
      newItems.forEach((item) => container.appendChild(document.importNode(item, true)));

      // Sembunyikan empty state jika sebelumnya tampil.
      const emptyState = container.querySelector<HTMLElement>('.empty-state');
      if (emptyState) emptyState.style.display = 'none';

      if (options.countSelector) {
        const localCount = document.querySelector(options.countSelector);
        const remoteCount = doc.querySelector(options.countSelector);
        if (localCount && remoteCount && remoteCount.textContent) {
          localCount.textContent = remoteCount.textContent;
        }
      }

      // Ambil status tombol berikutnya dari halaman yang baru diambil.
      const nextTrigger = doc.querySelector<HTMLAnchorElement>(options.loadMore);
      const nextWrapper = options.wrapper ? doc.querySelector<HTMLElement>(options.wrapper) : null;
      const nextHref = nextTrigger?.getAttribute('href') ?? '';
      const nextLabel = nextTrigger?.textContent?.trim() ?? '';
      const noMore =
        !nextTrigger ||
        !nextHref ||
        (nextWrapper ? nextWrapper.style.display === 'none' : false);

      if (noMore) {
        if (wrapper) wrapper.style.display = 'none';
        else trigger.hidden = true;
      } else {
        if (wrapper) wrapper.style.display = '';
        if (anchor) anchor.setAttribute('href', nextHref);
        trigger.hidden = false;
        setTriggerText(trigger, nextLabel || 'Tampilkan lainnya');
      }

      // Perbarui URL tanpa navigasi/scroll agar refresh menampilkan jumlah yang sama.
      try {
        const currentUrl = new URL(requestUrl, window.location.href);
        const nextUrl = currentUrl.pathname + currentUrl.search + currentUrl.hash;
        if (nextUrl !== window.location.pathname + window.location.search + window.location.hash) {
          window.history.replaceState(window.history.state, '', nextUrl);
        }
      } catch {
        // history.replaceState bisa gagal di beberapa mode privasi; abaikan.
      }
    } catch {
      skeletons.forEach((skeleton) => skeleton.remove());
      setTriggerText(trigger, 'Gagal memuat. Coba lagi');
    } finally {
      loading = false;
      trigger.removeAttribute('aria-busy');
      trigger.classList.remove('is-loading');
      container.removeAttribute('aria-busy');
      if ('disabled' in trigger) (trigger as HTMLButtonElement).disabled = false;
    }
  };

  trigger.addEventListener('click', onClick);
}
