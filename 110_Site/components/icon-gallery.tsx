'use client';

import { useEffect, useRef, useState } from 'react';
import apps from '@/content/icon-gallery.json';
import series from '@/content/icon-series.json';
import initial from '@/content/icon-initial.json';
import { useLanguage } from './language';

type Series = (typeof series)[number];
type IconApp = (typeof apps)[number];

function normalizeName(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

const initialIcons: Record<string, string> = initial;

function Preview({ app, collection, alt = '', eager = false, detail = false }: {
  app: IconApp;
  collection: Series;
  alt?: string;
  eager?: boolean;
  detail?: boolean;
}) {
  const key = collection.id + '/' + app.id;
  const original = '/icon-gallery/' + key + '.webp';
  const preview = '/images/icons/' + key + '.webp';
  const [loaded, setLoaded] = useState('');
  const ref = useRef<HTMLImageElement>(null);

  // A cell always has its own embedded preview. Only request sharper images
  // for visible cells, and never replace a working image with a failed one.
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let observer: IntersectionObserver | undefined;
    let image: HTMLImageElement | undefined;
    function upgrade() {
      observer?.disconnect();
      const request = new Image();
      image = request;
      request.fetchPriority = eager ? 'high' : 'auto';
      request.onload = () => setLoaded(request.src);
      request.onerror = () => {
        request.onerror = null;
        request.src = detail ? preview : original;
      };
      request.src = detail ? original : preview;
    }
    if (eager || !('IntersectionObserver' in window)) upgrade();
    else {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) upgrade();
      }, { rootMargin: '400px' });
      observer.observe(node);
    }
    return () => {
      observer?.disconnect();
      if (image) image.onload = image.onerror = null;
    };
  }, [detail, eager, original, preview]);

  return (
    <img
      ref={ref}
      src={loaded || initialIcons[key]}
      onError={() => setLoaded('')}
      alt={alt}
      width={288}
      height={288}
      decoding="async"
      draggable={false}
    />
  );
}

export function IconGallery() {
  const { traditional } = useLanguage();
  const [query, setQuery] = useState('');
  const [selectedApp, setSelectedApp] = useState<IconApp | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const appDialog = useRef<HTMLDialogElement>(null);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const keyword = normalizeName(query);
  const visibleApps = apps.filter(app =>
    [app.name, app.traditional, app.english].some(name => normalizeName(name).includes(keyword))
  );
  const compareLabel = traditional ? '並排對比' : '并排对比';
  const searchPlaceholder = traditional ? '搜尋應用名' : '搜索应用名';
  const searchLabel = `${searchPlaceholder}（中英文）`;
  const appName = (app: IconApp) => traditional ? app.traditional : app.name;

  useEffect(() => {
    if (selectedApp && appDialog.current && !appDialog.current.open) {
      appDialog.current.showModal();
    }
  }, [selectedApp]);

  function openComparison(app: IconApp, trigger: HTMLButtonElement) {
    dialogTrigger.current = trigger;
    setSelectedApp(app);
  }

  function closeComparison() {
    setSelectedApp(null);
    dialogTrigger.current?.focus({ preventScroll: true });
  }

  return (
    <main id="main" className="icon-exhibit shell">
      <section className="icon-intro" aria-labelledby="icon-title">
        <div className="icon-intro-copy">
          <p className="icon-kicker"><span /> ICON COLLECTION</p>
          <h1 id="icon-title">{traditional ? '雨藏萬象' : '雨藏万象'}</h1>
          <p className="icon-intro-description">
            {traditional ? '同一個應用，六種模樣。' : '同一个应用，六种模样。'}
          </p>
          <p className="icon-intro-count">
            {traditional ? '六套系列，每套 1000+ 款圖標' : '六套系列，每套 1000+ 款图标'}
          </p>
        </div>
        <figure className="icon-sample">
          <div className="icon-sample-art">
            {series.map(collection => (
              <label className="icon-sample-cell" htmlFor={`view-${collection.id}`} key={collection.id} data-series={collection.id}>
                <Preview app={apps[0]} collection={collection} alt={`${collection.name}${appName(apps[0])}`} eager />
              </label>
            ))}
          </div>
          <figcaption>
            <span>{appName(apps[0])} <span lang="en">{apps[0].english}</span></span>
            <span className="icon-sample-names">
              {series.map(collection => (
                <label key={collection.id} htmlFor={`view-${collection.id}`}>{collection.name}</label>
              ))}
            </span>
          </figcaption>
        </figure>
      </section>

      <section className="icon-gallery" aria-label={traditional ? '圖標預覽' : '图标预览'}>
        {series.map((collection, index) => (
          <input key={collection.id} className="sr-only icon-single" type="radio" name="icon-view"
            id={`view-${collection.id}`} value={collection.id} defaultChecked={index === 0}
            aria-label={collection.name} />
        ))}
        <input className="sr-only" type="radio" name="icon-view" id="view-compare" value="compare" aria-label={compareLabel} />
        <div className="icon-toolbar">
          <div className="icon-views" role="group" aria-label={traditional ? '選擇預覽方式' : '选择预览方式'}>
            {series.map(collection => (
              <label key={collection.id} htmlFor={`view-${collection.id}`} data-series={collection.id}>
                <span className="icon-series-dot" data-series={collection.id} aria-hidden="true" />
                {collection.name}
                <span className="icon-series-english" lang="en">{collection.english}</span>
              </label>
            ))}
          </div>
          <div className="icon-toolbar-actions">
            <label className="icon-compare-button" htmlFor="view-compare">
              <span className="icon-compare-symbol" aria-hidden="true">
                {series.map(collection => <i key={collection.id} />)}
              </span>
              {compareLabel}
            </label>
            <div className="icon-search" role="search">
              <input
                ref={searchInput}
                type="search"
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                value={query}
                onChange={event => setQuery(event.target.value)}
              />
              {query && (
                <button type="button" onClick={() => {
                  setQuery('');
                  searchInput.current?.focus();
                }}>
                  清除
                </button>
              )}
            </div>
          </div>
          <p className="icon-view-count" aria-live="polite">
            {series.map(collection => <span data-series={collection.id} key={collection.id}>{collection.name} · </span>)}
            <span data-series="compare">{compareLabel} · </span>
            {keyword
              ? (traditional ? `找到 ${visibleApps.length} 個應用` : `找到 ${visibleApps.length} 个应用`)
              : (traditional ? `精選 ${apps.length} 個應用` : `精选 ${apps.length} 个应用`)}
          </p>
        </div>

        {visibleApps.length === 0 ? (
          <p className="icon-empty">
            {traditional ? '沒有符合的應用。試試其他中英文名稱。' : '没有匹配的应用。试试其他中英文名称。'}
          </p>
        ) : (
          <table className="icon-board" aria-labelledby="icon-title">
            <thead>
              <tr>
                <th scope="col">{traditional ? '應用' : '应用'}</th>
                {series.map(collection => (
                  <th scope="col" key={collection.id}>
                    <label htmlFor={`view-${collection.id}`}>
                      <span className="icon-series-dot" data-series={collection.id} aria-hidden="true" />
                      {collection.name} <span className="icon-series-english" lang="en">{collection.english}</span>
                    </label>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleApps.map(app => (
                <tr key={app.id} data-app={app.id}>
                  <th scope="row">
                    <span className="icon-app-label">{appName(app)}</span>
                    {appName(app) !== app.english && <span className="icon-app-english" lang="en">{app.english}</span>}
                  </th>
                  {series.map(collection => (
                    <td key={collection.id} data-series={collection.id}>
                      <button
                        className="icon-card"
                        type="button"
                        aria-haspopup="dialog"
                        onClick={event => openComparison(app, event.currentTarget)}
                      >
                        <Preview app={app} collection={collection} alt={`${collection.name}${appName(app)}`} />
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <dialog className="icon-detail" ref={appDialog} aria-labelledby="icon-detail-title" onClose={closeComparison}>
        {selectedApp && (
          <>
            <div className="icon-detail-header">
              <div>
                <h2 id="icon-detail-title">{appName(selectedApp)}</h2>
                {appName(selectedApp) !== selectedApp.english && <p lang="en">{selectedApp.english}</p>}
              </div>
              <form method="dialog">
                <button type="submit" autoFocus>返回列表</button>
              </form>
            </div>
            <ul className="icon-detail-grid">
              {series.map(collection => (
                <li key={collection.id} data-series={collection.id}>
                  <Preview key={selectedApp.id} app={selectedApp} collection={collection} detail eager />
                  <span className="icon-app-label">{collection.name}</span>
                  <span className="icon-app-english" lang="en">{collection.english}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </dialog>
    </main>
  );
}
