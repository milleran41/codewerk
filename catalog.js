/* Single-page catalog. Project facts stay in projects.json; editorial text in catalog-copy.js. */
window.CodeWerkCatalog = (() => {
  const grid = document.querySelector('#projectsGrid');
  const search = document.querySelector('#catalogSearch');
  const dialog = document.querySelector('#programDialog');
  const detailBody = document.querySelector('#programDetailBody');
  const detailLanguage = document.querySelector('#detailLanguage');
  let projects = [];
  let searchIndex;
  let activeFilter = 'all';
  let activeId = null;
  let openedFromHistory = false;
  let closingFromNavigation = false;
  let returnFocus;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const icon = (name) => {
    const node = el('i');
    node.dataset.lucide = name;
    node.setAttribute('aria-hidden', 'true');
    return node;
  };
  const paintIcons = () => window.lucide?.createIcons();
  const normalize = (text) => String(text || '').toLocaleLowerCase().replaceAll('ё', 'е').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const copy = (project, language = currentLanguage) => ({ ...project, ...(projectTranslations[language]?.[project.id] || {}), ...(window.CodeWerkCatalogCopy[language].projects[project.id] || {}) });
  const platform = (project) => {
    if (project.id === 'linkvault') return 'Windows 11 x64';
    if (project.id === 'calendar-germany') return 'Chrome';
    if (project.crossPlatform) return 'Windows · macOS · Linux';
    if (project.id === 'link-manager') return `Windows · ${t('browser')}`;
    return 'Windows 10 / 11';
  };
  const categories = (p) => p.categories || (p.id === 'calendar-germany' ? ['extension'] : p.crossPlatform ? ['browser'] : p.id === 'link-manager' ? ['windows', 'browser'] : ['windows']);

  const action = (label, name, callback, style = 'button button-ghost') => {
    const button = el('button', style);
    button.type = 'button';
    if (name) button.append(icon(name));
    button.append(el('span', null, label));
    button.addEventListener('click', callback);
    return button;
  };
  const link = (label, url, name, style = 'button button-ghost') => {
    const a = el('a', style);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    if (name) a.append(icon(name));
    a.append(el('span', null, label));
    return a;
  };
  const fileLink = (label, url, name = 'download', style = 'button button-primary') => {
    const a = link(label, url, name, style);
    a.removeAttribute('target');
    a.setAttribute('download', '');
    return a;
  };
  const storeLink = (p) => link('Microsoft Store', p.storeUrl, 'shopping-bag');
  const download = (p) => {
    if (p.downloadAvailable === false || (!p.downloadUrl && !p.storeUrl)) {
      const button = action(t('downloadUnavailable'), 'download', () => {}, 'button button-primary');
      button.disabled = true;
      button.title = t(p.downloadUnavailableReason || 'downloadUnavailable');
      return button;
    }
    if (p.storeUrl && !p.downloadUrl) return storeLink(p);
    if (p.downloadMode === 'request') return link(t('requestDownload'), buildDownloadRequestLink(p), 'download', 'button button-primary');
    return fileLink(p.id === 'linkvault' ? say('Скачать бесплатно', 'Free download', 'Kostenlos herunterladen') : t('download'), p.downloadUrl);
  };
  const image = (src, alt) => {
    const wrapper = el('div', 'catalog-image');
    const img = el('img');
    img.src = src;
    img.alt = alt;
    img.loading = 'lazy';
    img.addEventListener('error', () => wrapper.replaceChildren(el('p', 'image-error', t('imageMissing'))), { once: true });
    wrapper.append(img);
    return wrapper;
  };

  const say=(ru,en,de)=>({ru,en,de}[currentLanguage]||en);
  const player=el('dialog','cinema');
  player.setAttribute('aria-labelledby','cinemaTitle');
  document.body.append(player);
  player.onclick=e=>{if(e.target===player)player.close()};
  player.onclose=()=>{player.replaceChildren();document.documentElement.classList.remove('screening')};
  function show(p,zoom=false){
    const box=el('div','cinemaBox'), bar=el('div','cinemaBar');
    const name=el('strong',null,p.title+(p.id==='linkvault'&&!zoom?' · Windows Desktop':''));
    name.id='cinemaTitle';
    const close=action('×',null,()=>player.close(),'cinemaClose');
    close.setAttribute('aria-label',say('Закрыть','Close','Schließen'));
    bar.append(name,close);box.append(bar);
    if(zoom){
      const img=el('img');img.src=p.screenshot;img.alt=p.title;box.append(img);
    }else if(p.videoUrl){
      const id=getYouTubeId(p.videoUrl);
      if(!/^[a-zA-Z0-9_-]{11}$/.test(id))return;
      if(location.protocol!=='file:'){
        const frame=el('iframe');frame.title=p.title;frame.allow='autoplay; fullscreen; picture-in-picture';
        frame.referrerPolicy='strict-origin-when-cross-origin';
        frame.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0';box.append(frame);
      }else box.append(el('p','offlineTip',say('Встроенный YouTube доступен на сайте. В локальной копии ролик можно открыть на YouTube.','Embedded playback is available on the website. Open YouTube from this local copy.','Der eingebettete Player ist auf der Website verfügbar. Lokal bitte YouTube öffnen.')));
      box.append(link(say('Открыть на YouTube','Open on YouTube','Auf YouTube öffnen'),p.videoUrl,'external-link'));
    }else{
      const v=el('video');v.src=p.movie;v.controls=true;v.playsInline=true;v.autoplay=true;
      v.onerror=()=>v.after(el('p','offlineTip',say('Не удалось открыть MP4.','Could not play MP4.','MP4 konnte nicht geöffnet werden.')));
      box.append(v)
    }
    player.replaceChildren(box);paintIcons();player.showModal();document.documentElement.classList.add('screening');close.focus();
  }
  const watch=p=>action(p.id==='linkvault'?say('Видео · Windows','Video · Windows','Video · Windows'):say('Смотреть видео','Watch video','Video ansehen'),'play',()=>show(p),'button button-ghost watch');
  const rail=el('nav','journey');document.body.append(rail);
  const mq=matchMedia('(min-width: 1000px) and (min-height: 680px) and (prefers-reduced-motion: no-preference)');
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>1-Math.pow(1-clamp(x),3);
  const positions=new WeakMap();
  let pending=false,lastFrame=0;
  function schedule(){
    if(!pending){ pending=true; requestAnimationFrame(refresh); }
  }
  function refresh(now){
    const instant=now===undefined;
    now=now??performance.now();
    pending=false;
    const dt=Math.min(40,Math.max(8,now-lastFrame));
    lastFrame=now;
    const H=innerHeight, animate=mq.matches;
    let active=-1, moving=false;
    const cards=Array.from(grid.querySelectorAll('.catalog-program'),a=>[a,a.getBoundingClientRect()]);
    cards.forEach(([a,r],i)=>{
      const stage=a.firstElementChild;
      if(r.top<H*.5&&r.bottom>H*.5)active=i;
      const goal=r.top/H;
      const old=positions.get(stage)??goal;
      const snap=instant||!animate||Math.abs(old-goal)>0.68||goal>1.3||r.bottom<-.3*H;
      // Preserve native scroll and compensate only the visible sticky layer.
      let y=snap?goal:goal+(old-goal)*Math.exp(-dt/88);
      if(Math.abs(y-goal)<.00025)y=goal;else moving=true;
      positions.set(stage,y);
      const end=1-r.height/H;
      const natural=v=>Math.max(0,v)+Math.min(0,v-end);
      const entry=clamp(y/1.08);
      const exit=clamp((end-y)/1.05);
      const lead=.85*entry*(1-entry)**2;
      const settle=.52*exit*(1-exit)**2;
      const offset=animate?H*(natural(y)-natural(goal)-lead+settle):0;
      const t=animate?clamp((.135-y)/.83):1;
      const f=1-(1-t)**3*(1+3*t);
      const u=ease((t-.46)/.54);
      const buttons=ease((t-.54)/.46);
      const style=stage.style;
      style.setProperty('--shift',f);
      style.setProperty('--reveal',u);
      style.setProperty('--buttons',buttons);
      style.setProperty('--lift',offset.toFixed(2)+'px');
      style.setProperty('--drift',animate?(exit*exit).toFixed(4):'0');
      stage.lastChild.inert=buttons<.2;
    });
    rail.hidden=active<0;
    [...rail.children].forEach((b,i)=>b.setAttribute('aria-current',String(i===active)));
    if(moving)schedule();
  }
  ['scroll','resize','pageshow'].forEach(e=>addEventListener(e,schedule,{passive:true}));
  mq.addEventListener('change',schedule);
  function navigation(){
    rail.replaceChildren();
    for(const a of grid.querySelectorAll('.catalog-program')){
      const title=a.querySelector('h3').textContent;
      const b=action('',null,()=>window.scrollTo({top:scrollY+a.getBoundingClientRect().top+(mq.matches?innerHeight*.76:0),behavior:mq.matches?'smooth':'instant'}),'journeyDot');
      b.title=title;b.setAttribute('aria-label',title);rail.append(b)
    }
    schedule()
  }
  const buildCard = (raw, index) => {
    const p = copy(raw);
    const article = el('article', 'catalog-program');
    article.id = p.id;
    const meta = el('div', 'catalog-meta');
    meta.append(el('span', 'catalog-number', String(index + 1).padStart(2, '0')), el('span', null, platform(p)));
    const title = el('h3', 'catalog-program-title', p.title);
    article.setAttribute('aria-labelledby', `title-${p.id}`);
    title.id = `title-${p.id}`;
    const heading = el('div', 'catalog-program-heading');
    heading.append(title);
    const shot = action('', null, () => show(p,true), 'catalog-shot');
    shot.setAttribute('aria-label', say("Увеличить","Zoom","Vergrößern")+" · "+p.title);
    shot.addEventListener('focus',()=>{if(mq.matches&&shot.matches(':focus-visible')&&article.lastChild.lastChild.inert){window.scrollTo({top:scrollY+article.getBoundingClientRect().top+innerHeight*.76,behavior:'instant'});refresh()}});
    shot.append(image(p.screenshot, t('screenshot', { title: p.title })));
    const bottom = el('div', 'catalog-program-bottom');
    const text = el('div');
    text.append(el('p', 'catalog-tagline', p.tagline), el('p', 'catalog-description', p.description));
    const actions = el('div', 'catalog-program-actions');
    const details = action(t('details'), 'arrow-up-right', () => open(p.id), 'button button-primary');
    details.dataset.detailFor = p.id;
    actions.append(details);
    if (p.storeUrl && p.downloadUrl) {
      actions.classList.add('has-store');
      actions.append(storeLink(p));
    }
    actions.append(download(p));
    actions.lastChild.className = 'button button-ghost';
    if (p.id === 'linkvault') actions.append(link('GitHub', p.githubUrl, 'github'));
    if (p.webUrl) {
      const browser = link(t('openInBrowser'), p.webUrl, 'external-link');
      browser.title = t('browserNote');
      actions.append(browser);
    }
    if (p.qrImage) {
      const qr = el('details', 'catalog-qr');
      qr.append(el('summary', null, t('qrLabel')));
      const qrImage = el('img');
      qrImage.src = p.qrImage;
      qrImage.alt = t('qrAlt');
      qrImage.width = 100;
      qrImage.height = 100;
      qr.append(qrImage);
      actions.append(qr);
    }
    bottom.append(text, actions);
    if(p.videoUrl||p.movie) actions.prepend(watch(p));
    if(p.githubUrl && p.showRepositoryLink!==false) actions.append(link('GitHub',p.githubUrl,'github'));
    const stage=el('div','stage');stage.append(meta,heading,shot,bottom);article.append(stage);
    return article;
  };

  const rebuildIndex = () => {
    const records = projects.map((p) => ({
      id: p.id,
      names: normalize([p.id, p.title, ...(p.searchAliases || []), ...['ru', 'en', 'de'].map(lang => copy(p, lang).title)].join(' ')),
      text: normalize(['ru', 'en', 'de'].map(lang => { const c = copy(p, lang); return [c.description, c.tagline, ...(c.features || []), ...(c.sections || []).flat()].join(' '); }).join(' '))
    }));
    searchIndex = window.Fuse ? new Fuse(records, { keys: [{ name: 'names', weight: 0.7 }, { name: 'text', weight: 0.3 }], threshold: 0.32, ignoreLocation: true, includeScore: true, minMatchCharLength: 2 }) : null;
  };
  const searchIds = () => {
    const query = normalize(search.value).trim();
    if (!query) return null;
    const stop = new Set(['как', 'для', 'мне', 'хочу', 'нужно', 'что', 'где', 'из', 'the', 'for', 'with', 'want', 'how', 'can', 'und', 'ich', 'eine', 'ein', 'mit', 'fur']);
    const terms = query.split(/[^\p{L}\p{N}]+/u).filter(term => term.length > 1 && !stop.has(term));
    const scores = new Map();
    for (const term of terms.length ? terms : [query]) {
      const matches = searchIndex ? searchIndex.search(term) : projects.filter(p => normalize(JSON.stringify(p)).includes(term)).map(p => ({ item: p, score: 0 }));
      for (const { item, score } of matches) scores.set(item.id, (scores.get(item.id) || 0) + 1 - (score || 0));
    }
    const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    const cutoff = (ranked[0]?.[1] || 0) * 0.65;
    return ranked.filter(([, score]) => score >= cutoff).map(([id]) => id);
  };

  const renderList = () => {
    const ids = searchIds();
    let visible = projects.filter(p => (activeFilter === 'all' || categories(p).includes(activeFilter)) && (!ids || ids.includes(p.id)));
    if (ids) visible.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    grid.replaceChildren(...visible.map(buildCard));navigation();
    document.querySelector('#catalogCount').textContent = t('results', { count: visible.length });
    document.querySelector('#clearCatalogSearch').hidden = !search.value;
    if (!visible.length) {
      const empty = el('div', 'catalog-empty');
      empty.append(icon('search-x'), el('h3', null, t('emptyTitle')), el('p', null, t('emptyText')), action(t('reset'), 'rotate-ccw', reset));
      grid.append(empty);
    }
    paintIcons();
  };
  const reset = () => {
    search.value = '';
    activeFilter = 'all';
    document.querySelectorAll('[data-catalog-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.catalogFilter === 'all')));
    renderList();
    search.focus();
  };

  const renderDetails = (raw) => {
    const p = copy(raw);
    const previousScroll = detailBody.scrollTop;
    document.querySelector('#programDialogTitle').textContent = p.title;
    detailLanguage.value = currentLanguage;
    const intro = el('section', 'detail-intro');
    intro.append(el('p', 'catalog-meta', platform(p)), el('h2', null, p.tagline), el('p', 'detail-lead', p.description));
    const downloads = el('div', 'detail-actions');
    const primaryDownload = download(p);
    if (p.id === 'linkvault') downloads.append(primaryDownload, storeLink(p));
    else {
      if (p.storeUrl && p.downloadUrl) downloads.append(storeLink(p));
      downloads.append(primaryDownload);
    }
    if (p.webUrl) downloads.append(link(t('openInBrowser'), p.webUrl, 'external-link'));
    if (p.portablePreviewUrl) downloads.append(fileLink(t('portablePreview'), p.portablePreviewUrl, 'flask-conical', 'button button-ghost'));
    if (p.videoUrl||p.movie) downloads.append(watch(p));
    if (p.showRepositoryLink !== false && p.githubUrl) downloads.append(link('GitHub', p.githubUrl, 'github'));
    intro.append(downloads);
    if (p.webUrl) intro.append(el('p', 'detail-note', t('browserNote')));
    if (p.downloadAvailable === false) intro.append(el('p', 'detail-note', t(p.downloadUnavailableReason || 'downloadUnavailable')));
    if (p.version) intro.append(el('p', 'detail-version', `${t('releaseLabel')}: ${p.version}`));
    if (p.updatedAt) intro.append(el('p', 'detail-version', `${t('updatedDate')}: ${p.updatedAt}`));
    if (p.languages?.length) intro.append(el('p', 'detail-version', `${t('appLanguages')}: ${p.languages.join(', ')}`));
    if (p.licenseType) intro.append(el('p', 'detail-version', `${t('distribution')}: ${t(`license_${p.licenseType}`)}`));
    if (p.price?.amount != null && p.price?.currency) intro.append(el('p', 'detail-version', new Intl.NumberFormat(currentLanguage, { style: 'currency', currency: p.price.currency }).format(p.price.amount)));
    if (p.contentDraft) intro.append(el('p', 'detail-note', t('draftNotice')));
    const media = el('section', 'detail-gallery');
    media.setAttribute('aria-label', t('gallery'));
    const sources = [...new Set([p.screenshot, ...(p.gallery || []).map(entry => entry.src || entry)].filter(Boolean))];
    let selected = 0;
    const showImage = () => {
      const current = sources[selected];
      media.querySelector('.catalog-image')?.remove();
      media.prepend(image(current, t('screenshot', { title: p.title })));
      const counter = media.querySelector('.gallery-counter');
      if (counter) counter.textContent = `${selected + 1} / ${sources.length}`;
    };
    if (sources.length > 1) {
      const controls = el('div', 'gallery-controls');
      const previous = action('', 'chevron-left', () => { selected = (selected - 1 + sources.length) % sources.length; showImage(); });
      const next = action('', 'chevron-right', () => { selected = (selected + 1) % sources.length; showImage(); });
      previous.setAttribute('aria-label', t('galleryPrevious'));
      next.setAttribute('aria-label', t('galleryNext'));
      controls.append(previous, el('span', 'gallery-counter'), next);
      media.append(controls);
    }
    if (sources.length) showImage();
    const content = el('div', 'detail-reading');
    const facts = el('section', 'detail-facts');
    facts.append(el('h3', null, t('features')));
    const list = el('ul');
    (p.features || []).forEach(feature => list.append(el('li', null, feature)));
    facts.append(list);
    content.append(facts);
    (p.sections || []).forEach(([title, text], index) => {
      const section = el('section', `detail-section detail-section-${index % 2}`);
      section.append(el('span', 'section-number', String(index + 1).padStart(2, '0')), el('h3', null, title), el('p', null, text));
      content.append(section);
    });
    if (p.downloadAvailable !== false && p.installSteps?.length) {
      const help = el('details', 'detail-help');
      help.append(el('summary', null, t('requirementsTitle')));
      const steps = el('ol');
      p.installSteps.forEach(step => steps.append(el('li', null, step)));
      help.append(steps);
      content.append(help);
    }
    const actions = el('section', 'detail-feedback');
    actions.append(link(t('updatesProjectButton'), buildUpdatesLink(p), 'bell'), link(t('feedbackProjectButton'), buildFeedbackLink(p), 'message-square'), action(t('reviewsButton', { count: getPublishedReviewsForProject(p).length }), 'messages-square', () => openProjectReviews(p)), action(t('shareProgram'), 'send', () => openEmailPreview(p)), action(t('ratingButton'), 'star', () => openProjectRating(p)));
    content.append(actions);
    detailBody.replaceChildren(intro, media, content);
    detailBody.scrollTop = previousScroll;
    paintIcons();
  };

  const open = (id, updateHistory = true) => {
    const p = projects.find(item => item.id === id);
    if (!p) return;
    if (!dialog.open) returnFocus = document.activeElement;
    activeId = id;
    renderDetails(p);
    if (!dialog.open) {
      dialog.showModal();
      detailBody.scrollTop = 0;
      document.body.classList.add('catalog-open');
      document.querySelector('#closeProgramDialog').focus();
    }
    if (updateHistory && location.hash !== `#${id}`) {
      history.pushState({ catalogDetail: id }, '', `#${id}`);
      openedFromHistory = true;
    }
  };
  const syncHash = () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    if (projects.some(p => p.id === id)) {
      if (!dialog.open || activeId !== id) open(id, false);
    } else if (dialog.open) {
      closingFromNavigation = true;
      dialog.close();
    }
  };

  document.querySelector('#closeProgramDialog').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.addEventListener('cancel', event => {
    const child = dialog.querySelector('.modal.is-open');
    if (child) { event.preventDefault(); closeModal(child); }
  });
  dialog.addEventListener('close', () => {
    dialog.querySelectorAll('.modal.is-open').forEach(closeModal);
    document.body.classList.remove('catalog-open');
    if (!closingFromNavigation && location.hash === `#${activeId}`) {
      if (openedFromHistory && history.state?.catalogDetail) history.back();
      else history.replaceState(null, '', '#projects');
    }
    closingFromNavigation = false;
    openedFromHistory = false;
    const focus = returnFocus?.isConnected ? returnFocus : document.querySelector(`[data-detail-for="${activeId}"]`);
    focus?.focus({ preventScroll: true });
    activeId = null;
  });
  // Legacy review/share/rating dialogs must be inside the native modal's top layer.
  document.querySelectorAll('.modal:not(#aboutModal)').forEach(modal => dialog.append(modal));
  detailLanguage.addEventListener('change', () => document.querySelector(`[data-lang="${detailLanguage.value}"]`).click());
  document.querySelector('#clearCatalogSearch').addEventListener('click', () => { search.value = ''; renderList(); search.focus(); });
  search.addEventListener('input', renderList);
  document.querySelectorAll('[data-catalog-filter]').forEach(button => button.addEventListener('click', () => {
    activeFilter = button.dataset.catalogFilter;
    document.querySelectorAll('[data-catalog-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    renderList();
  }));
  window.addEventListener('popstate', syncHash);
  window.addEventListener('hashchange', syncHash);
  return {
    render(data) {
      projects = data.filter(p => p.status === 'published').sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
      rebuildIndex();
      renderList();
      if (activeId && dialog.open) renderDetails(projects.find(p => p.id === activeId));
      else syncHash();
    },
    translate() {
      search.placeholder = t('searchPlaceholder');
      document.querySelector('#clearCatalogSearch').setAttribute('aria-label', t('clearSearch'));
      detailLanguage.setAttribute('aria-label', t('language'));
      document.querySelector('#closeProgramDialog').title = t('closeLabel');
      document.querySelector('.catalog-filters').setAttribute('aria-label', t('features'));
      paintIcons();
    }
  };
})();
