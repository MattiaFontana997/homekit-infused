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
      :host{display:block;color:var(--primary-text-color);font-family:inherit}
      *{box-sizing:border-box}
      .shell{max-width:980px;margin:auto;padding:0 20px 36px}
      .header{background:#242426;color:#f1f5fa;min-height:92px;padding:12px 10px 24px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;box-shadow:0 5px 12px #0002}
      .header h1{font-size:24px;letter-spacing:-.025em;line-height:1.2;margin:13px 0 0;font-weight:700}
      .header .date{display:none}
      .header-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}
      .header-actions .round{position:relative;display:grid;place-items:center;flex:0 0 38px;width:38px;height:38px;padding:0;border:0;border-radius:50%;background:#eef6ff;color:#242426;cursor:pointer}
      .header-actions .round ha-icon{--mdc-icon-size:20px}
      .header-actions .round:disabled{opacity:.9;cursor:default}
      .header-actions .round[aria-expanded=true]{outline:2px solid #7ba9ff}
      .header-actions .bubble{position:absolute;top:-2px;right:-2px;min-width:16px;height:16px;padding:0 3px;border-radius:999px;background:#e00000;color:#fff;font-size:11px;font-weight:bold;display:grid;place-items:center}
      .header-actions .bubble[hidden]{display:none}
      .header-actions .profile-round{background:#49494c;color:#fff}
      .header-panel{background:#242426;color:#f1f5fa;padding:12px 16px;border-top:1px solid #ffffff20}
      .header-panel[hidden]{display:none}
      .header-panel p{margin:4px 0 10px}
      .header-panel button{display:inline-flex;align-items:center;gap:6px;border:1px solid #ffffff40;border-radius:12px;padding:8px 12px;margin:4px 6px 4px 0}
      @media(max-width:600px){.header{padding:10px 12px 16px;flex-direction:column;gap:10px}.header h1{margin:4px 0 0;font-size:23px}.header-actions{justify-content:flex-start;gap:7px}.header-actions .round{width:34px;height:34px;flex-basis:34px}}

      .date,.muted{color:var(--secondary-text-color);font-size:14px}
      h1{font-size:clamp(28px,5vw,42px);letter-spacing:-.04em;margin:8px 0 20px;line-height:1.15}
      h2{font-size:22px;letter-spacing:-.025em;margin:30px 0 12px}
      .profile,.chip,.nav a{border-radius:24px;background:var(--card-background-color,#fff);color:var(--primary-text-color);border:1px solid var(--divider-color,transparent)}
      .profile{padding:10px 12px;display:flex;align-items:center;gap:8px}
      .chip{display:inline-flex;align-items:center;gap:8px;padding:10px 15px;font-size:14px}
      .chip ha-icon{color:#e8a128}
      .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      .tile{position:relative;min-width:0;border-radius:20px;overflow:hidden;background:var(--card-background-color,#fff);border:1px solid var(--divider-color,transparent);transition:background .15s}
      .tile.on{background:#fff4d6;color:#24201a;border-color:#e8cf8c}
      .tile .toggle{width:100%;min-height:136px;padding:18px 14px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:18px}
      button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;text-align:left}
      button:focus-visible,a:focus-visible{outline:2px solid var(--primary-color);outline-offset:-3px}
      button:disabled{opacity:.55;cursor:not-allowed}
      .toggle ha-icon{--mdc-icon-size:30px;color:var(--secondary-text-color)}
      .on .toggle ha-icon{color:#d69000}
      .labels{display:grid;gap:4px;width:100%;overflow-wrap:anywhere}
      .name{font-size:16px;font-weight:650}
      .state{font-size:13px;opacity:.75}
      .details{position:absolute;top:10px;right:10px;padding:5px;border-radius:10px}
      .details ha-icon{--mdc-icon-size:18px}
      .nav{display:flex;gap:10px;margin-top:30px;flex-wrap:wrap}
      .nav a{display:flex;flex:1;align-items:center;justify-content:center;gap:8px;text-decoration:none;padding:14px;font-weight:600;min-width:100px}
      .nav a.active{background:var(--primary-color);color:var(--text-primary-color,#fff);border-color:transparent}
      .error{color:var(--error-color,#b00020);font-size:14px;margin-top:10px}
      @media(max-width:540px){.shell{padding:20px 12px}.tiles{gap:8px}.tile{border-radius:16px}.tile .toggle{min-height:116px;padding:14px 9px}.name{font-size:14px}.profile{padding:9px}.profile span{display:none}.details{right:4px;top:5px}}
      @media(max-width:320px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
    `;
    const shell=this.el('main','shell');
    const header=this.el('div','header');
    const heading=this.el('div');
    this.date=this.el('div','date');
    this._headingEl=this.el('h1');
    heading.append(this.date,this._headingEl);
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
    profile.append(this.icon('mdi:account-circle'));
    profile.setAttribute('aria-label','Profilo');
    profile.setAttribute('aria-expanded','false');
    profile.addEventListener('click',()=>this.showHeaderPanel({name:'Profilo',profile:true},profile));
    this._profileBtn=profile;
    actions.append(profile);
    header.append(heading,actions);
    shell.append(this.el('h2','',this.config.section || 'Preferiti'));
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
      tile.append(toggle,details);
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
    shell.append(nav);
    this.shadowRoot.append(style,header,this._headerPanel,shell);
  }
  showHeaderPanel(entry,btn){
    const same=this._openHeader?.btn===btn;
    if(this._openHeader) this._openHeader.btn.setAttribute('aria-expanded','false');
    this._openHeader=same?null:{entry,btn};
    this._headerPanel.hidden=same;
    if(!same){btn.setAttribute('aria-expanded','true');this.renderHeaderPanel();}
  }
  renderHeaderPanel(){
    if(!this._openHeader || !this._hass) return;
    const entry=this._openHeader.entry;
    this._headerPanel.replaceChildren();
    const label=this.el('strong','',entry.profile?(this._hass.user?.name || 'Profilo'):entry.name);
    const state=entry.entity?this._hass.states[entry.entity]?.state:undefined;
    this._headerPanel.append(label,this.el('p','',entry.profile?this.date.textContent:(state===undefined?'Indicatore non ancora configurato': 'Stato: '+state)));
    for(const id of (entry.details || [])){
      const entity=this._hass.states[id];
      if(!entity) continue;
      const btn=this.el('button','', (entity.attributes.friendly_name || id)+' · '+entity.state);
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
    this._headingEl.textContent=this.config.title === 'greeting' ? greeting : this.config.title || 'Home';
    for(const item of this._headerBadges){
      const state=item.entry.entity ? h.states[item.entry.entity]?.state : undefined;
      const available=state!==undefined && !['unknown','unavailable'].includes(state);
      const n=available ? Number(state) : NaN;
      const show=Number.isFinite(n) && n>0;
      item.badge.hidden=!show;
      item.badge.textContent=show ? String(n) : '';
      item.btn.title=(item.entry.name || 'Stato')+': '+(available?state:'Non configurato');
    }
    if(this._openHeader) this.renderHeaderPanel();
    for(const t of this.tiles) {
      const entity=h.states[t.entity.entity];
      const active=entity?.state==='on';
      t.name.textContent=t.entity.name || entity?.attributes?.friendly_name || t.entity.entity;
      const disabled=!entity || ['unknown','unavailable'].includes(entity.state);
      t.toggle.disabled=disabled;
      t.toggle.setAttribute('aria-pressed',String(active));
      t.tile.classList.toggle('on',active);
      t.state.textContent=disabled?'Non disponibile':active?'Accesa':entity.state==='off'?'Spenta':entity.state;
      t.glyph.setAttribute('icon',t.entity.icon || entity?.attributes?.icon || 'mdi:lightbulb');
    }
  }
}
if(!customElements.get('hki-lab-card')) customElements.define('hki-lab-card', HkiLabCard);
