// 検証環境・オフライン版から本番の計測先へデータを送らない。
(() => {
  if (location.hostname !== 'okinawa-goukaku.jp' || location.protocol !== 'https:') return;
  const id = 'G-QB9X0232K7';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  let referrer = '';
  try {
    if (document.referrer) referrer = new URL(document.referrer).origin + '/';
  } catch {}
  window.gtag('config', id, {
    page_location: location.origin + location.pathname,
    page_referrer: referrer,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.append(script);
})();
