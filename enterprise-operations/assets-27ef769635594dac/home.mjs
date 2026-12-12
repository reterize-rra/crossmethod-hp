const nav=document.querySelector('#work-nav');
nav.addEventListener('toggle',event=>{
 if(event.target.open)for(const other of nav.querySelectorAll('details[open]'))if(other!==event.target)other.open=false;
},true);
nav.addEventListener('click',event=>{
 const quarterly=event.target.closest('#quarterly-entry');
 const action=event.target.closest('button[data-view]');
 if(!quarterly&&!action)return;
 if(quarterly){
  event.preventDefault();
  nav.querySelector('[data-view="companies"]').click();
  const field=document.querySelector('#company-search');
  if(field.getClientRects().length){field.focus();field.scrollIntoView({block:'center'});}
 }else if(action.getAttribute('aria-current')==='page'){
  document.querySelector('#view-title').scrollIntoView({block:'start'});
 }
});

// The original dashboard owns the authenticated counts and clears them on logout.
const dashboard = document.querySelector('#dashboard');
const workspace = document.querySelector('#workspace');
if (dashboard && workspace) {
  const syncCounts = () => {
    for (const badge of document.querySelectorAll('[data-count]')) {
      const source = dashboard.querySelector('a[href="' + badge.dataset.count + '"] strong');
      const value = source?.textContent || '—';
      badge.textContent = badge.dataset.prefix + ' ' + value;
      badge.classList.toggle('quiet', value === '—' || value === '0件');
    }
  };
  new MutationObserver(syncCounts).observe(dashboard, {childList:true, subtree:true});
  syncCounts();

  // Keep pending operations, recovery prompts and active forms reachable.
  const operations = document.querySelector('#operations');
  operations.classList.add('home-ready');
  nav.addEventListener('click', event => {
    if (event.target.closest('button[data-view], #quarterly-entry')) {
      operations.classList.add('show-workspace');
    }
  }, true);
  workspace.querySelector('a[href="#portal-home"]').addEventListener('click', () => {
    operations.classList.remove('show-workspace');
    for (const item of nav.querySelectorAll('details[open]')) item.open = false;
  });
  new MutationObserver(() => {
    if (operations.hidden) operations.classList.remove('show-workspace');
  }).observe(operations, {attributes:true, attributeFilter:['hidden']});
}
