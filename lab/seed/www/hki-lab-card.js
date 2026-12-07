// Independently implemented HKI-style development prototype.
class HkiLabCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this.tiles = [];
  }
  setConfig(config) {
    if (!Array.isArray(config.entities)) throw new Error('entities must be a list');
    this.config = config;
    this.build();
    this.refresh();
  }
  set hass(value) {
    this._hass = value;
    this.refresh();
  }
  getCardSize() { return 7; }
  el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  icon(name) {
    const icon = this.el('ha-icon');
    icon.setAttribute('icon', name);
    return icon;
  }
  build() {
    this.shadowRoot.replaceChildren();
    this.tiles = [];
    const style = this.el('style');
    style.textContent = `
      :host {
        display:block; font-family:inherit; color:var(--primary-text-color);
        --hki-surface:var(--ha-card-background,var(--card-background-color,var(--primary-background-color)));
        --hki-header:var(--hki-header-background,var(--app-header-background-color,var(--hki-surface)));
        --hki-header-text:var(--hki-header-text-color,var(--app-header-text-color,var(--primary-text-color)));
        --hki-accent:var(--primary-color);
        --hki-line:var(--divider-color);
        --hki-radius:var(--hki-card-radius,20px);
        --hki-alert:var(--error-color,#d32f2f);
        --hki-on:var(--state-light-active-color,var(--state-active-color,var(--accent-color,var(--primary-color))));
      }
      *{box-sizing:border-box}
      .header{position:relative;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:20px 24px;min-height:100px;background:var(--hki-header);color:var(--hki-header-text);border-bottom:1px solid var(--hki-line);box-shadow:0 6px 24px rgb(0 0 0 / 6%)}
      .header h1{font-size:clamp(23px,2.1vw,30px);letter-spacing:-.04em;line-height:1.15;margin:0;font-weight:720}
      .header .date{display:block;color:inherit;opacity:.65;font-size:12px;margin:6px 0 0;text-transform:capitalize}
      .header-actions{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap}
      .header-actions .round{position:relative;display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;padding:0;border:1px solid color-mix(in srgb,var(--hki-header-text) 14%,transparent);border-radius:50%;background:var(--hki-badge-background,color-mix(in srgb,var(--hki-header-text) 8%,var(--hki-header)));color:var(--hki-badge-color,var(--hki-header-text));cursor:pointer;transition:transform .18s,background .18s,box-shadow .18s,color .18s}
      .header-actions .round ha-icon{--mdc-icon-size:21px}
      .header-actions .round.has-count{background:color-mix(in srgb,var(--hki-accent) 15%,var(--hki-header));color:var(--hki-accent);border-color:color-mix(in srgb,var(--hki-accent) 38%,transparent)}
      .header-actions .round[aria-expanded=true]{outline:2px solid var(--hki-accent);outline-offset:3px}
      .header-actions .round:active{transform:scale(.92)}
      .header-actions .bubble{position:absolute;top:-4px;right:-4px;min-width:19px;height:19px;padding:0 4px;border:2px solid var(--hki-header);border-radius:999px;background:var(--hki-alert);color:white;font-size:10px;font-weight:750;display:grid;place-items:center;font-variant-numeric:tabular-nums}
      .header-actions .bubble[hidden]{display:none}
      .header-actions .profile-round{margin-left:4px;background:color-mix(in srgb,var(--hki-accent) 18%,var(--hki-header));color:var(--hki-header-text);font-size:15px;font-weight:750}
      .header-panel{position:absolute;z-index:3;top:calc(100% + 10px);right:24px;width:min(360px,calc(100% - 32px));background:var(--hki-surface);color:var(--primary-text-color);padding:18px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);box-shadow:0 16px 45px rgb(0 0 0 / 18%);animation:reveal .16s ease-out}
      .header-panel[hidden]{display:none}
      .panel-top{display:flex;justify-content:space-between;align-items:center;gap:12px}
      .panel-top strong{font-size:17px}
      .panel-close{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:color-mix(in srgb,var(--primary-text-color) 7%,transparent)}
      .header-panel p{margin:8px 0 14px;color:var(--secondary-text-color);font-size:14px}
      .header-panel .entity-detail{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;border:1px solid var(--hki-line);border-radius:12px;padding:12px;margin:6px 0 0}
      .shell{max-width:1280px;margin:auto;padding:8px 24px 36px}
      h2{font-size:22px;letter-spacing:-.03em;margin:28px 0 14px;font-weight:700}
      .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
      .tile{position:relative;min-width:0;border-radius:var(--hki-radius);overflow:hidden;background:var(--hki-surface);border:1px solid var(--hki-line);box-shadow:0 3px 12px rgb(0 0 0 / 4%);transition:transform .18s,background .18s,border-color .18s,box-shadow .18s}
      .tile.on{background:color-mix(in srgb,var(--hki-on) 14%,var(--hki-surface));border-color:color-mix(in srgb,var(--hki-on) 48%,var(--hki-line))}
      .tile .toggle{width:100%;min-height:140px;padding:18px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:18px}
      button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;text-align:left}
      button:focus-visible,a:focus-visible{outline:2px solid var(--hki-accent);outline-offset:-3px}
      button:disabled{opacity:.55;cursor:not-allowed}
      .toggle ha-icon{--mdc-icon-size:27px;color:var(--secondary-text-color);width:46px;height:46px;display:grid;place-items:center;background:color-mix(in srgb,var(--primary-text-color) 6%,transparent);border-radius:15px}
      .on .toggle ha-icon{color:var(--hki-on);background:color-mix(in srgb,var(--hki-on) 17%,transparent)}
      .labels{display:grid;gap:5px;width:100%;overflow-wrap:anywhere}
      .name{font-size:16px;font-weight:650}
      .state{font-size:13px;color:var(--secondary-text-color)}
      .on .state{color:var(--primary-text-color)}
      .details{position:absolute;top:12px;right:12px;padding:6px;border-radius:50%;color:var(--secondary-text-color)}
      .details ha-icon{--mdc-icon-size:19px}
      .nav{display:flex;gap:8px;margin:28px auto 0;max-width:400px;padding:5px;border:1px solid var(--hki-line);border-radius:24px;background:var(--hki-surface)}
      .nav a{display:flex;flex:1;align-items:center;justify-content:center;gap:8px;text-decoration:none;padding:11px 14px;font-size:14px;font-weight:650;color:var(--secondary-text-color);border-radius:19px}
      .nav a.active{background:color-mix(in srgb,var(--hki-accent) 14%,var(--hki-surface));color:var(--hki-accent)}
      .error{color:var(--hki-alert);font-size:14px;margin-top:10px}
      @keyframes reveal{from{opacity:0;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}}
      @media(hover:hover){.header-actions .round:hover{transform:translateY(-2px);box-shadow:0 4px 12px rgb(0 0 0 / 12%)}.tile:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgb(0 0 0 / 8%)}.details:hover,.entity-detail:hover{background:color-mix(in srgb,var(--primary-text-color) 6%,transparent)}}
      @media(max-width:750px){.header{padding:16px;flex-direction:column;align-items:flex-start;gap:16px}.header-actions{justify-content:flex-start;gap:8px}.header-panel{right:12px}.header-actions .round{width:36px;height:36px;flex-basis:36px}.shell{padding:4px 14px 28px}.tiles{grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.tile .toggle{min-height:122px;padding:12px}.name{font-size:14px}.details{top:7px;right:5px}.toggle ha-icon{width:38px;height:38px;--mdc-icon-size:23px}}
      @media(max-width:360px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
      .shell{max-width:1450px;padding:22px 24px 40px}
      .dashboard-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(270px,1fr);gap:18px;align-items:start}
      .hero{position:relative;isolation:isolate;overflow:hidden;border:1px solid var(--hki-line);border-radius:calc(var(--hki-radius) + 8px);padding:24px;min-height:210px;display:flex;flex-direction:column;justify-content:space-between;gap:22px;background:var(--hki-surface);background:linear-gradient(125deg,color-mix(in srgb,var(--hki-accent) 15%,var(--hki-surface)),var(--hki-surface) 68%);box-shadow:0 6px 24px rgb(0 0 0 / 6%)}
      .hero::after{content:'';position:absolute;z-index:-1;right:-60px;top:-100px;width:340px;height:340px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--hki-accent) 22%,transparent),transparent 70%);pointer-events:none}
      .hero-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
      .eyebrow{font-size:11px;font-weight:750;letter-spacing:.13em;text-transform:uppercase;color:var(--secondary-text-color)}
      .hero h2{margin:8px 0 5px;font-size:clamp(25px,3vw,36px);line-height:1.12}
      .hero-sub{color:var(--secondary-text-color);font-size:14px}
      .hero-icon{width:58px;height:58px;border-radius:20px;display:grid;place-items:center;background:color-mix(in srgb,var(--hki-accent) 13%,var(--hki-surface));color:var(--hki-accent)}
      .hero-icon ha-icon{--mdc-icon-size:32px}
      .hero-bottom{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .metric{display:flex;flex-direction:column;gap:7px;min-width:0;padding:12px;border:1px solid color-mix(in srgb,var(--primary-text-color) 10%,transparent);border-radius:15px;background:color-mix(in srgb,var(--hki-surface) 82%,transparent)}
      .metric-label{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--secondary-text-color)}
      .metric-label ha-icon{--mdc-icon-size:15px}
      .metric-value{font-size:clamp(20px,3vw,28px);font-weight:730;letter-spacing:-.05em;line-height:1.1;font-variant-numeric:tabular-nums}
      .side-panel{padding:20px;border:1px solid var(--hki-line);border-radius:calc(var(--hki-radius) + 4px);background:var(--hki-surface);box-shadow:0 4px 18px rgb(0 0 0 / 4%);min-height:210px}
      .side-panel h2{margin:0 0 5px;font-size:20px}
      .quick-list{display:grid;gap:9px;margin-top:16px}
      .quick{display:flex;align-items:center;gap:10px;min-height:52px;padding:9px 12px;border:1px solid var(--hki-line);border-radius:14px;font-weight:600;background:color-mix(in srgb,var(--primary-text-color) 3%,var(--hki-surface))}
      .quick ha-icon{color:var(--hki-accent);--mdc-icon-size:21px}
      .quick:active{transform:scale(.98)}
      .quick:hover{border-color:var(--hki-accent)}
      .section-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:26px 0 12px}
      .section-head h2{margin:0}
      .section-head span{font-size:12px;color:var(--secondary-text-color)}
      .tile{border-radius:calc(var(--hki-radius) + 2px)}
      .tile .toggle{min-height:162px}
      .tile.on .toggle ha-icon{box-shadow:0 0 18px color-mix(in srgb,var(--hki-on) 22%,transparent)}
      .status-dot{position:absolute;top:17px;right:47px;width:8px;height:8px;border-radius:50%;background:var(--divider-color)}
      .tile.on .status-dot{background:var(--hki-on)}
      .nav{display:none}
      .lab-note{margin-top:22px;font-size:12px;color:var(--secondary-text-color);text-align:center}
      @media(max-width:850px){.dashboard-grid{grid-template-columns:1fr}.side-panel{min-height:0}.quick-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:750px){.shell{padding:14px 12px 30px}.hero{padding:17px;min-height:180px}.hero-icon{width:46px;height:46px;border-radius:15px}.hero-icon ha-icon{--mdc-icon-size:26px}.hero-bottom{gap:6px}.metric{padding:9px 7px}.metric-label{font-size:11px}.metric-label ha-icon{display:none}.side-panel{padding:15px}.tile .toggle{min-height:130px}.status-dot{top:12px;right:34px}}
      @media(max-width:360px){.quick-list{grid-template-columns:1fr}.metric-value{font-size:18px}}
      @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
    `;
    const shell=this.el('main','shell');
    const header=this.el('div','header');
    const heading=this.el('div');
    this.date=this.el('div','date');
    this._headingEl=this.el('h1');
    heading.append(this._headingEl,this.date);
    const actions=this.el('div','header-actions');
    this._headerBadges=[];
    this._headerPanel=this.el('div','header-panel');
    this._headerPanel.hidden=true;
    this._openHeader=null;
    for(const entry of (this.config.header_badges || [])){
      const btn=this.el('button','round');
      btn.type='button';
      btn.append(this.icon(entry.icon || 'mdi:circle-outline'));
      const badge=this.el('span','bubble');
      badge.hidden=true;
      btn.append(badge);
      btn.setAttribute('aria-label',entry.name || 'Stato');
      btn.setAttribute('aria-expanded','false');
      btn.addEventListener('click',()=>this.showHeaderPanel(entry,btn));
      actions.append(btn);
      this._headerBadges.push({entry,btn,badge});
    }
    const profile=this.el('button','round profile-round');
    profile.type='button';
    this._profileInitial=this.el('span','','?');
    profile.append(this._profileInitial);
    profile.setAttribute('aria-label','Profilo');
    profile.setAttribute('aria-expanded','false');
    profile.addEventListener('click',()=>this.showHeaderPanel({name:'Profilo',profile:true},profile));
    this._profileBtn=profile;
    actions.append(profile);
    header.append(heading,actions,this._headerPanel);
    header.addEventListener('keydown',e=>{if(e.key==='Escape' && this._openHeader){e.preventDefault();this.closeHeaderPanel(true);}});
    const isHome=this.config.title==='greeting';
    this._overview=null;
    this._quickButtons=[];
    if(isHome){
      const overview=this.el('div','dashboard-grid');
      const hero=this.el('section','hero');
      const top=this.el('div','hero-top');
      const copy=this.el('div');
      this._heroTitle=this.el('h2','','La tua casa, a colpo d’occhio');
      this._heroSummary=this.el('div','hero-sub');
      copy.append(this.el('div','eyebrow','Home overview'),this._heroTitle,this._heroSummary);
      const symbol=this.el('div','hero-icon');
      symbol.append(this.icon('mdi:home-heart'));
      top.append(copy,symbol);
      const metrics=this.el('div','hero-bottom');
      this._overview=[];
      for(const metric of (this.config.overview_metrics || [])){
        const box=this.el('div','metric');
        const label=this.el('span','metric-label');
        label.append(this.icon(metric.icon || 'mdi:information-outline'),this.el('span','',metric.name));
        const value=this.el('span','metric-value','—');
        box.append(label,value);metrics.append(box);
        this._overview.push({metric,value});
      }
      hero.append(top,metrics);
      const side=this.el('section','side-panel');
      side.append(this.el('h2','','Azioni rapide'),this.el('div','hero-sub','Controlla le luci con un tocco.'));
      const quick=this.el('div','quick-list');
      for(const action of (this.config.quick_actions || [])){
        if(!['turn_on','turn_off'].includes(action.service) || !Array.isArray(action.entities)) continue;
        const btn=this.el('button','quick');
        btn.type='button';
        btn.append(this.icon(action.icon || 'mdi:lightbulb'),this.el('span','',action.name));
        btn.addEventListener('click',async ()=>{
          if(!this._hass || btn.disabled) return;
          btn.disabled=true;
          try{
            this.error.textContent='';
            await this._hass.callService('homeassistant',action.service,{entity_id:action.entities});
          }catch(e){this.error.textContent='Comando non riuscito: '+(e.message || e);}
          finally{btn.disabled=false;}
        });
        quick.append(btn);
        this._quickButtons.push(btn);
      }
      side.append(quick);overview.append(hero,side);shell.append(overview);
    }
    const sectionHead=this.el('div','section-head');
    sectionHead.append(this.el('h2','',this.config.section || 'Preferiti'),this.el('span','',this.config.entities.length+' elementi'));
    shell.append(sectionHead);
    const grid=this.el('div','tiles');
    for (const entity of this.config.entities) {
      if (!entity.entity) continue;
      const tile=this.el('div','tile');
      const toggle=this.el('button','toggle');
      toggle.type='button';
      const glyph=this.icon(entity.icon || 'mdi:lightbulb');
      const labels=this.el('div','labels');
      const name=this.el('span','name');
      const state=this.el('span','state');
      labels.append(name,state);
      toggle.append(glyph,labels);
      toggle.addEventListener('click',async ()=>{
        if (!this._hass || toggle.disabled) return;
        this.error.textContent='';
        try {
          await this._hass.callService('homeassistant','toggle',{entity_id:entity.entity});
        } catch(e) { this.error.textContent='Comando non riuscito: '+(e.message || e); }
      });
      const details=this.el('button','details');
      details.type='button';
      details.setAttribute('aria-label','Dettagli '+(entity.name || entity.entity));
      details.append(this.icon('mdi:dots-horizontal'));
      details.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entity.entity},bubbles:true,composed:true})));
      const dot=this.el('span','status-dot');
      dot.setAttribute('aria-hidden','true');
      tile.append(toggle,dot,details);
      grid.append(tile);
      this.tiles.push({entity,tile,toggle,name,state,glyph});
    }
    shell.append(grid);
    this.error=this.el('div','error');
    this.error.setAttribute('role','status');
    shell.append(this.error);
    const nav=this.el('nav','nav');
    for (const entry of (this.config.navigation || [])) {
      if (!/^\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(entry.path || '')) continue;
      const link=this.el('a', entry.path === location.pathname ? 'active' : '');
      link.href=entry.path;
      if(entry.path === location.pathname) link.setAttribute('aria-current','page');
      link.append(this.icon(entry.icon || 'mdi:apps'),this.el('span','',entry.name || entry.path));
      nav.append(link);
    }
    shell.append(nav,this.el('div','lab-note','HKI Development · Ambiente di simulazione'));
    this.shadowRoot.append(style,header,shell);
    shell.addEventListener('pointerdown',()=>this.closeHeaderPanel());
  }
  showHeaderPanel(entry,btn){
    const same=this._openHeader?.btn===btn;
    if(this._openHeader) this._openHeader.btn.setAttribute('aria-expanded','false');
    this._openHeader=same?null:{entry,btn};
    this._headerPanel.hidden=same;
    if(!same){btn.setAttribute('aria-expanded','true');this.renderHeaderPanel();}
  }
  closeHeaderPanel(restoreFocus=false){
    if(!this._openHeader) return;
    const btn=this._openHeader.btn;
    btn.setAttribute('aria-expanded','false');
    this._openHeader=null;
    this._headerPanel.hidden=true;
    if(restoreFocus) btn.focus();
  }
  renderHeaderPanel(){
    if(!this._openHeader || !this._hass) return;
    const entry=this._openHeader.entry;
    this._headerPanel.replaceChildren();
    const label=this.el('strong','',entry.profile?(this._hass.user?.name || 'Profilo'):entry.name);
    const top=this.el('div','panel-top');
    const close=this.el('button','panel-close');
    close.type='button';
    close.setAttribute('aria-label','Chiudi');
    close.append(this.icon('mdi:close'));
    close.addEventListener('click',()=>this.closeHeaderPanel(true));
    top.append(label,close);
    const state=entry.entity?this._hass.states[entry.entity]?.state:undefined;
    const n=Number(state);
    const summary=state===undefined?'Indicatore non ancora configurato':state==='on'?'Attivo':state==='off'?'Non attivo':Number.isFinite(n)?(n===0?'Nessun dispositivo attivo':n+' dispositivi attivi'):'Stato: '+state;
    this._headerPanel.append(top,this.el('p','',entry.profile?this.date.textContent:summary));
    for(const id of (entry.details || [])){
      const entity=this._hass.states[id];
      if(!entity) continue;
      const btn=this.el('button','entity-detail');
      btn.append(this.el('span','',entity.attributes.friendly_name || id),this.el('span','state',entity.state==='on'?'Acceso':entity.state==='off'?'Spento':entity.state));
      btn.type='button';
      btn.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:id},bubbles:true,composed:true})));
      this._headerPanel.append(btn);
    }
  }
  refresh() {
    if(!this.config || !this._hass || !this._headingEl) return;
    const h=this._hass;
    const date=new Date();
    const hour=Number(new Intl.DateTimeFormat('it-IT',{hour:'numeric',hourCycle:'h23',timeZone:'Europe/Rome'}).format(date));
    this.date.textContent=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Rome'}).format(date);
    const greeting=hour<6?'Buonanotte':hour<12?'Buongiorno':hour<18?'Buon pomeriggio':'Buonasera';
    this._profileBtn.title=h.user?.name || 'Profilo';
    this._profileInitial.textContent=(h.user?.name || '?').trim().slice(0,1).toUpperCase() || '?';
    this._headingEl.textContent=this.config.title === 'greeting' ? greeting : this.config.title || 'Home';
    for(const item of this._headerBadges){
      const state=item.entry.entity ? h.states[item.entry.entity]?.state : undefined;
      const available=state!==undefined && !['unknown','unavailable'].includes(state);
      const n=available ? (state==='on'?1:state==='off'?0:Number(state)) : NaN;
      const show=Number.isFinite(n) && n>0;
      item.btn.classList.toggle('has-count',show);
      item.badge.hidden=!show;
      item.badge.textContent=show ? String(n) : '';
      item.btn.title=(item.entry.name || 'Stato')+': '+(available?state:'Non configurato');
    }
    if(this._openHeader){
      const entry=this._openHeader.entry;
      const snapshot=JSON.stringify([h.user?.name,this.date.textContent,entry.entity?h.states[entry.entity]?.state:null,(entry.details || []).map(id=>[h.states[id]?.state,h.states[id]?.attributes?.friendly_name])]);
      if(this._openHeader.snapshot!==snapshot){this._openHeader.snapshot=snapshot;this.renderHeaderPanel();}
    }
    if(this._overview){
      const count=Number(h.states['sensor.lab_lights_on']?.state);
      this._heroSummary.textContent=Number.isFinite(count)?(count===0?'Tutte le luci demo sono spente.':count===1?'Una luce demo è accesa.':count+' luci demo sono accese.'):'Stato della casa non disponibile.';
      for(const {metric,value} of this._overview){
        const entity=h.states[metric.entity];
        const state=entity?.state;
        const available=state!==undefined && !['unknown','unavailable'].includes(state);
        value.textContent=available?(metric.labels?.[state] || state)+(metric.unit || ''):'—';
      }
    }
    for(const t of this.tiles) {
      const entity=h.states[t.entity.entity];
      const active=entity?.state==='on';
      t.name.textContent=t.entity.name || entity?.attributes?.friendly_name || t.entity.entity;
      const disabled=!entity || ['unknown','unavailable'].includes(entity.state);
      t.toggle.disabled=disabled;
      t.toggle.setAttribute('aria-pressed',String(active));
      t.tile.classList.toggle('on',active);
      t.state.textContent=disabled?'Non disponibile':active?(t.entity.on_label || 'Attivo'):entity.state==='off'?(t.entity.off_label || 'Non attivo'):entity.state;
      t.glyph.setAttribute('icon',t.entity.icon || entity?.attributes?.icon || 'mdi:lightbulb');
    }
  }
}
if(!customElements.get('hki-lab-card')) customElements.define('hki-lab-card', HkiLabCard);
