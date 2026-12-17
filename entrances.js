(() => {
  if (!('IntersectionObserver' in window)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const observer = new IntersectionObserver(entries => {
    for(const entry of entries){
      if(!entry.isIntersecting || entry.intersectionRatio < .18) continue;
      const node=entry.target;
      observer.unobserve(node);
      node.classList.remove('cw-await');
      if(reduced.matches || node.matches(':focus-within')) continue;
      node.classList.add('cw-once');
    }
  },{threshold:[0,.18]});
  function reveal(selector, from, delay=0, step=0){
    document.querySelectorAll(selector).forEach((node,i)=>{
      const dx=from==='left'?-1:from==='right'?1:0;
      node.style.setProperty('--cw-x',dx* Math.min(50,innerWidth*.045)+'px');
      node.style.setProperty('--cw-y',from==='bottom'?'28px':'0px');
      node.style.setProperty('--cw-delay',Math.min(250,delay*2+i*step*2)+'ms');
      node.style.setProperty('--cw-time',from==='fade'?'950ms':'1170ms');
      if(!reduced.matches){
        node.classList.add('cw-await');
        observer.observe(node);
      }
    });
  }
  reveal('#projects .eyebrow, #contacts .section-heading','fade');
  reveal('#projects h2, #about h2, .support-panel > div:first-child','left');
  reveal('.catalog-intro, .catalog-filter-row','fade',45);
  reveal('.catalog-search, .updates-panel > div','bottom');
  reveal('.author-copy p','right',20,35);
  reveal('.updates-panel > a, .support-donate','right',55);
  reveal('.contact-card p:first-child','left');
  reveal('.contact-card p:not(:first-child)','bottom',30,40);
  reveal('.section-return-top','fade',60);
  reveal('.footer','bottom',45);
  reduced.addEventListener('change',()=>{
    if(reduced.matches){
      observer.disconnect();
      document.querySelectorAll('.cw-await,.cw-once').forEach(n=>n.classList.remove('cw-await','cw-once'));
    }
  });
})();
