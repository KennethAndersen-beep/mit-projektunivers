(() => {
  'use strict';
  // Aktivering kræver særskilt godkendelse og en ny samtykkeversion.
  const enabled = false;
  const key = 'du-statistik';
  const version = 'udkast-1';
  const lifetime = 180 * 86400000;
  const paths = ['/', '/index.html', '/naturruter/', '/naturruter/index.html',
    '/faelles-dataplatform/', '/faelles-dataplatform/index.html', '/autocamper/Autocamper.html'];
  const mapPage = !!document.getElementById('kort');
  const panel = document.createElement('details');
  panel.id = 'du-statistik';
  panel.innerHTML = `
    <summary>Privatliv og statistik</summary>
    <div>
      <strong>Kladde · Statistik er slået fra</strong>
      <p>Med dit ja må jeg bruge Cloudflare Web Analytics til at måle besøg og hastighed.
      Valget er frivilligt og kan ændres her.</p>
      <details>
        <summary>Hvordan behandles oplysningerne?</summary>
        <p>Udkast · Kenneth Andersen er projektejer. Dataansvarlig, kontakt og aftaledækning
        skal bekræftes inden aktivering. Statistikken er slået fra i denne kladde.</p>
        <p>Ved samtykke (GDPR art. 6, stk. 1, litra a) modtager Cloudflare oplysninger om side,
        henvisning, enhed, indlæsningstid og et id for sidevisningen. IP-adressen bruges bl.a.
        til landebestemmelse og kasseres ifølge Cloudflare. Leverandøren angiver ingen
        statistikcookies. Besøg er ikke et mål for unikke personer.</p>
        <p>Behandling kan ske uden for EU, også i USA. EU-USA Data Privacy Framework kan
        dække certificerede overførsler. Andre overførsler kan kræve standardkontrakter og
        yderligere garantier. Det konkrete grundlag afventer kontrol.</p>
        <p>Cloudflare angiver syv dage med komplette målinger og derefter aggregering eller
        stikprøver. Statistik er tilgængelig i seks måneder. Endelig slettefrist er ikke bekræftet.</p>
        <p>Dit valg, tidspunkt og tekstversion gemmes lokalt i op til 180 dage og sendes ikke
        til Cloudflare. Vælg Nej tak her for at trække samtykke tilbage. Det påvirker ikke
        lovligheden af tidligere behandling. Du kan efter omstændighederne bede om indsigt,
        rettelse, sletning, begrænsning og dataportabilitet og klage til Datatilsynet.</p>
      </details>
      <p role="status"></p>
      <div class="du-valg"><button type="button">Tillad statistik</button><button type="button">Nej tak</button></div>
    </div>`;
  document.body.append(panel);
  const status = panel.querySelector('[role=status]');
  const [yes, no] = panel.querySelectorAll('button');
  let started = false;
  let stopped = false;
  let timer;
  const veto = key + '-afvist';
  let denied = false;
  let channel;
  try {
    channel = new BroadcastChannel(key);
    channel.onmessage = () => {
      blockStaleConsent();
      sync();
    };
  } catch { /* Lagringshændelser fungerer stadig ved vellykket skrivning. */ }

  // Hvis en gammel accept ikke kan fjernes, må fanen ikke genbruge den.
  // Prøv igen efter navigation, før en eventuel accept læses.
  function blockStaleConsent() {
    denied = true;
    stop();
    try { sessionStorage.setItem(veto, '1'); } catch {}
  }

  function read() {
    try {
      if (sessionStorage.getItem(veto)) {
        localStorage.removeItem(key);
        if (localStorage.getItem(key) === null) sessionStorage.removeItem(veto);
        return null;
      }
      if (denied) return null;
      const item = JSON.parse(localStorage.getItem(key));
      const age = Date.now() - item?.time;
      if (item?.version === version && Number.isSafeInteger(item.time) &&
          typeof item.allow === 'boolean' && age >= 0 && age < lifetime) return item;
      if (item !== null) localStorage.removeItem(key);
    } catch { /* Ingen gyldig beslutning */ }
    return null;
  }

  function stop() {
    if (!started || stopped) return;
    stopped = true;
    // At fjerne scriptet stopper ikke dets pagehide-lyttere. Begræns resten
    // af dokumentets forbindelser til egne ressourcer og eksisterende kortdata.
    const policy = document.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "connect-src 'self' blob: data: https://tiles.openfreemap.org https://geofa.geodanmark.dk https://raw.githubusercontent.com; " +
      "img-src 'self' blob: data: https://tiles.openfreemap.org";
    document.head.append(policy);
  }

  function sync() {
    clearTimeout(timer);
    const item = read();
    status.textContent = item ? (item.allow ? 'Dit valg er ja.' : 'Dit valg er nej.') : 'Du har ikke valgt endnu.';
    if (item) timer = setTimeout(sync, Math.min(2147483647, Math.max(1, item.time + lifetime - Date.now())));
    if (!item?.allow) return stop();
    if (stopped) status.textContent += ' Genindlæs for at anvende dit ja.';
    if (!enabled || document.hidden || started || location.origin !== 'https://dataunivers.dk' ||
        !paths.includes(location.pathname) || location.search || location.hash) return;
    started = true;
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.setAttribute('data-cf-beacon', '{"token": "de50c1da3de94529bcbe991667a613a5"}');
    script.onerror = () => { status.textContent = 'Statistik kunne ikke indlæses.'; };
    document.head.append(script);
  }

  function choose(allow) {
    if (!allow) stop();
    try {
      sessionStorage.removeItem(veto);
      denied = false;
      localStorage.setItem(key, JSON.stringify({allow, version, time: Date.now()}));
      if (read()?.allow !== allow) throw new Error();
    } catch {
      stop();
      blockStaleConsent();
      try { localStorage.removeItem(key); } catch {}
      channel?.postMessage('stop');
      status.textContent = 'Valget kunne ikke gemmes. Statistik er blokeret på denne side. Slet evt. tidligere valg i browseren.';
      return;
    }
    sync();
    panel.open = false;
    panel.firstElementChild.focus({preventScroll: true});
  }
  yes.onclick = () => choose(true);
  no.onclick = () => choose(false);
  window.addEventListener('storage', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('pagehide', () => { if (!read()?.allow) stop(); }, true);
  document.addEventListener('visibilitychange', sync, true);
  panel.open = !mapPage && !read();
  if (mapPage) {
    new ResizeObserver(() => {
      document.body.style.setProperty('--du-height', panel.offsetHeight + 'px');
      window.dispatchEvent(new Event('resize'));
    }).observe(panel);
  }
  sync();
})();
