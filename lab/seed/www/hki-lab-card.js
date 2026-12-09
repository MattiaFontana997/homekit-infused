// Independently implemented HKI-style development prototype.
class HkiLabCard extends HTMLElement {
  static resourceRevision = 47;
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this.tiles = [];
  }
  setConfig(config) {
    if (!Array.isArray(config.entities)) throw new Error('entities must be a list');
    this.config = config.portable_dashboard&&!Array.isArray(config.header_badges)?{...config,header_badges:HkiLabCard.defaultHeaderBadges()}:config;
    this._layoutEpoch=(this._layoutEpoch || 0)+1;
    this._layoutTask=null;
    this._dependencyTask=null;this._dependencyInventory=null;
    this._themeCatalog=null;this._themeTask=null;
    this._layoutLoaded=false;
    this._layoutRevision=0;
    this._savedSections=null;
    this._sharedSections=null;this._personal={revision:0,sections:null};this._favorites=[];
    this._quickActions=[];
    this._demoIds=[];
    this._stillCameras=new Set();
    this._pages=[];
    this._roomEntities={};
    this._pageKey=this.resolvePageKey();
    this.build();
    this.refresh();
    this.loadLayout();
  }
  set hass(value) {
    this._hass = value;
    this.refresh();
    this.loadLayout();
    this.applyLocalTheme();
  }
  getCardSize() { return 7; }
  static defaultHeaderBadges(){
    return [['Climatizzazione','thermometer'],['Tapparelle','blinds'],['Porte','door'],['Finestre','window-closed'],['Movimento','motion-sensor'],['Dispositivi','power-plug'],['Luci','lightbulb'],['Sicurezza','lock'],['Telecamere','cctv']].map(([name,icon])=>({name,icon:'mdi:'+icon,details:[],...(name==='Sicurezza'?{kind:'security'}:{})}));
  }
  static dashboardConfig(){
    const navigation=[{name:'Home',path:'/hki-lab/home',icon:'mdi:home-outline'},{name:'Stanze',path:'/hki-lab/menu',icon:'mdi:floor-plan'}];
    const card=(title,key)=>({type:'custom:hki-lab-card',title,layout_key:key,entities:[],sections:[],navigation,header_badges:HkiLabCard.defaultHeaderBadges(),portable_dashboard:true});
    return {title:'HKI',views:[{title:'Home',path:'home',type:'panel',cards:[card('greeting','home')]},{title:'Stanze',path:'menu',type:'panel',cards:[card('Stanze','menu')]}]};
  }
  dashboardPath(view){
    const first=this.config?.portable_dashboard?location.pathname.split('/').filter(Boolean)[0]:null;
    const base=first&&/^[a-zA-Z0-9_-]+$/.test(first)&&!['config','developer-tools','lovelace'].includes(first)?first:'hki-lab';
    return '/'+base+'/'+view;
  }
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
        --hki-picture-background:var(--ha-picture-card-background-color,rgba(0,0,0,0.72));
        --hki-picture-text:var(--ha-picture-card-text-color,#fff);
        --hki-line:var(--ha-card-border-color,var(--divider-color,color-mix(in srgb,var(--primary-text-color) 11%,transparent)));
        --hki-radius:var(--hki-card-radius,var(--ha-card-border-radius,18px));
        --hki-panel:var(--hki-panel-background,var(--hki-surface));
        --hki-control:var(--hki-control-radius,13px);
        --hki-glass:var(--hki-glass-filter,none);
        background:var(--hki-canvas-background,transparent);
        --hki-alert:color-mix(in srgb,var(--error-color,#d32f2f) 70%,var(--primary-text-color));
        --hki-success:var(--success-color,#238b45);
        --hki-muted:var(--secondary-text-color);
        --hki-soft:color-mix(in srgb,var(--primary-text-color) 5%,var(--hki-surface));
        --hki-shadow:var(--ha-card-box-shadow,0 2px 6px rgb(0 0 0 / 3%),0 8px 22px rgb(0 0 0 / 3%));
      }
      *{box-sizing:border-box}
      button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;text-align:left}
      button:focus-visible,a:focus-visible{outline:2px solid var(--hki-accent);outline-offset:2px}
      button:disabled{opacity:.55;cursor:not-allowed}
      button, a{-webkit-tap-highlight-color:transparent}
      [hidden]{display:none!important}
      h1,h2,p{margin:0}
      .header{position:relative;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:8px 22px;min-height:60px;background:var(--hki-header);backdrop-filter:var(--hki-glass);-webkit-backdrop-filter:var(--hki-glass);color:var(--hki-header-text);border-bottom:1px solid var(--hki-line)}
      .header h1{font-size:21px;letter-spacing:-.035em;font-weight:650;line-height:1.15}
      .header .date{font-size:11px;opacity:.68;margin-top:3px;text-transform:capitalize}
      .header-actions{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap}
      .header-actions .round{position:relative;display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;padding:0;border:1px solid color-mix(in srgb,var(--hki-header-text) 10%,transparent);border-radius:50%;background:var(--hki-badge-background,color-mix(in srgb,var(--hki-header-text) 6%,var(--hki-header)));color:var(--hki-badge-color,var(--hki-header-text));transition:background .16s,transform .16s}
      .header-actions .round ha-icon{--mdc-icon-size:18px}
      .header-actions .round.has-count{color:var(--hki-accent);background:color-mix(in srgb,var(--hki-accent) 12%,var(--hki-header))}
      .header-actions .round[aria-expanded=true]{outline:2px solid var(--hki-accent);outline-offset:2px}
      .header-actions .bubble{position:absolute;top:-4px;right:-4px;min-width:16px;height:16px;padding:0 3px;border:2px solid var(--hki-header);border-radius:999px;background:var(--hki-alert);color:var(--text-primary-color,#fff);font-size:9px;font-weight:700;display:grid;place-items:center;font-variant-numeric:tabular-nums}
      .header-actions .profile-round{margin-left:5px;background:color-mix(in srgb,var(--hki-accent) 16%,var(--hki-header));font-size:14px;font-weight:700}
      .header-actions .round.security-secure{color:var(--hki-success);background:color-mix(in srgb,var(--hki-success) 14%,var(--hki-header))}
      .header-actions .round.security-alert{color:var(--hki-alert);background:color-mix(in srgb,var(--hki-alert) 14%,var(--hki-header))}
      .header-actions .round.security-pending{color:var(--warning-color,#b87b00);background:color-mix(in srgb,var(--warning-color,#b87b00) 14%,var(--hki-header))}
      .header-panel{position:absolute;z-index:3;top:calc(100% + 8px);right:18px;width:min(385px,calc(100% - 24px));max-height:min(65vh,480px);overflow:auto;background:var(--hki-panel);color:var(--primary-text-color);padding:17px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);box-shadow:0 14px 40px rgb(0 0 0 / 17%);animation:reveal .16s ease-out}
      .panel-top,.widget-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
      .panel-top strong{font-size:17px;letter-spacing:-.02em}
      .panel-close{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--hki-soft)}
      .header-panel p{margin:9px 0 12px;color:var(--hki-muted);font-size:13px}
      .header-panel .entity-detail,.profile-item{display:flex;width:100%;align-items:center;gap:10px;border:1px solid var(--hki-line);border-radius:12px;padding:12px;margin:6px 0 0;font-size:13px}
      .entity-detail{justify-content:space-between}
      .entity-detail .entity-label{display:flex;align-items:center;gap:9px;min-width:0;overflow-wrap:anywhere}
      .entity-detail .entity-label ha-icon{flex-shrink:0;--mdc-icon-size:19px;color:var(--hki-muted)}
      .entity-detail .state{max-width:45%;text-align:right}
      .entity-detail.is-active .state{color:var(--primary-text-color);font-weight:650}
      .profile-item span{flex:1}
      .profile-item ha-icon:first-child{color:var(--hki-accent)}
      .status-empty,.status-warning{display:flex;align-items:center;gap:9px;padding:10px 0;font-size:13px;color:var(--hki-muted)}
      .status-empty ha-icon{color:var(--hki-success);--mdc-icon-size:21px}
      .status-empty.incomplete ha-icon,.status-warning ha-icon{color:var(--warning-color,#b87b00)}
      .status-warning{font-size:12px}
      .shell{max-width:1500px;margin:auto;padding:26px 28px 40px;container-type:inline-size}
      .sections-layout{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:26px 20px;align-items:start}
      .hki-section{grid-column:span 12;min-width:0}
      .hki-section[data-width="half"]{grid-column:span 6}
      .hki-section[data-width="third"]{grid-column:span 4}
      .hki-section[data-width="two-thirds"]{grid-column:span 8}
      .section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 12px;min-height:32px}
      .section-title{display:flex;align-items:center;gap:9px;min-width:0}
      .section-title ha-icon{color:var(--hki-muted);--mdc-icon-size:20px}
      .section-title h2{font-size:18px;font-weight:680;letter-spacing:-.025em;overflow-wrap:anywhere}
      .section-head .section-meta{font-size:11px;color:var(--hki-muted);white-space:nowrap}
      .tiles{display:grid;grid-template-columns:repeat(var(--section-cols,4),minmax(0,1fr));gap:12px}
      .tile{position:relative;min-width:0;border-radius:var(--hki-radius);background:var(--hki-surface);border:1px solid var(--hki-line);box-shadow:var(--hki-shadow);transition:background .18s,border-color .18s,transform .18s}
      .tile.on{background:color-mix(in srgb,var(--tile-accent,var(--hki-accent)) 9%,var(--hki-surface));border-color:color-mix(in srgb,var(--tile-accent,var(--hki-accent)) 36%,var(--hki-line))}
      .tile .toggle{width:100%;min-height:125px;padding:14px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:14px}
      .toggle ha-icon{--mdc-icon-size:23px;color:var(--hki-muted);width:40px;height:40px;display:grid;place-items:center;background:var(--hki-soft);border-radius:var(--hki-control);transition:background .18s,color .18s}
      .on .toggle ha-icon{color:var(--tile-accent,var(--hki-accent));background:color-mix(in srgb,var(--tile-accent,var(--hki-accent)) 17%,transparent)}
      .labels{display:grid;gap:4px;width:100%;overflow-wrap:anywhere}
      .name{font-size:14px;font-weight:650;line-height:1.25}
      .state{font-size:12px;color:var(--hki-muted);line-height:1.25}
      .on .state{color:var(--primary-text-color)}
      .details{position:absolute;top:10px;right:9px;padding:6px;border-radius:50%;color:var(--hki-muted)}
      .details ha-icon{--mdc-icon-size:18px}
      .status-dot{position:absolute;top:21px;right:46px;width:6px;height:6px;border-radius:50%;background:color-mix(in srgb,var(--hki-muted) 30%,transparent);pointer-events:none}
      .tile.on .status-dot{background:var(--tile-accent,var(--hki-accent));box-shadow:0 0 0 3px color-mix(in srgb,var(--tile-accent,var(--hki-accent)) 15%,transparent)}
      .tile.is-unavailable .status-dot{background:var(--warning-color,#b87b00)}
      .quick-surface{padding:0}
      .quick-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .quick-row{display:flex;align-items:center;min-width:0;min-height:76px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface);box-shadow:var(--hki-shadow)}
      .quick-row .quick{display:flex;align-items:center;min-width:0;flex:1;min-height:74px;padding:11px;gap:9px;font-size:13px;font-weight:650;overflow-wrap:anywhere}
      .quick-row .quick ha-icon{display:grid;place-items:center;flex-shrink:0;width:36px;height:36px;border-radius:12px;background:color-mix(in srgb,var(--hki-accent) 10%,var(--hki-surface));color:var(--hki-accent);--mdc-icon-size:21px}
      .quick-row .edit{padding:8px;color:var(--hki-muted);flex-shrink:0}
      .edit ha-icon{--mdc-icon-size:17px}
      .quick-row.is-running{opacity:.7}
      .info-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:12px}
      .info-tile{min-width:0;min-height:125px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface);padding:14px;display:flex;flex-direction:column;justify-content:space-between;gap:7px;box-shadow:var(--hki-shadow);text-align:left}
      .info-tile .info-top{display:flex;align-items:center;gap:7px;color:var(--hki-muted);font-size:12px;overflow-wrap:anywhere}
      .info-top ha-icon{--mdc-icon-size:19px;color:var(--hki-accent);flex-shrink:0}
      .info-value{font-size:28px;font-weight:700;letter-spacing:-.045em;line-height:1.1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      .info-tile .info-sub{font-size:12px;color:var(--hki-muted);overflow-wrap:anywhere}
      .info-tile:disabled{cursor:default;opacity:1}
      .info-tile[data-kind="weather"]{background:linear-gradient(140deg,color-mix(in srgb,var(--hki-accent) 8%,var(--hki-surface)),var(--hki-surface) 75%)}
      .small-action{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--hki-line);border-radius:10px;padding:7px 10px;color:var(--primary-text-color);font-size:12px;font-weight:650;white-space:nowrap}
      .small-action ha-icon{--mdc-icon-size:16px}
      .hero-sub,.empty-note{font-size:13px;color:var(--hki-muted)}
      .empty-note{grid-column:1/-1;padding:9px 0}
      .schedule-list{display:grid;gap:8px;margin-top:16px}
      .schedule-row{display:grid;grid-template-columns:58px minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:11px;border:1px solid var(--hki-line);border-radius:13px}
      .schedule-time{font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}
      .schedule-name{font-weight:650;font-size:14px;overflow-wrap:anywhere}
      .schedule-desc{font-size:12px;color:var(--hki-muted);margin-top:4px;overflow-wrap:anywhere}
      .schedule-toggle{border-radius:20px;padding:6px 9px;border:1px solid var(--hki-line);font-size:11px;color:var(--hki-muted)}
      .schedule-toggle[aria-pressed=true]{color:var(--primary-text-color);background:color-mix(in srgb,var(--hki-accent) 13%,var(--hki-surface));border-color:transparent}
      .editor{color:var(--primary-text-color);background:var(--hki-panel);border:1px solid var(--hki-line);border-radius:var(--hki-radius);padding:22px;width:min(460px,calc(100vw - 28px));max-height:85dvh;overflow:auto;box-shadow:0 20px 70px rgb(0 0 0 / 24%)}
      .editor::backdrop{background:rgb(0 0 0 / 42%);backdrop-filter:blur(4px)}
      .editor form{display:grid;gap:14px}
      .editor h2{font-size:20px;font-weight:680;letter-spacing:-.02em}
      .editor label{display:grid;gap:6px;font-size:13px;font-weight:600}
      .editor input:not([type=checkbox]),.editor select{width:100%;font:inherit;color:var(--primary-text-color);background:var(--hki-soft);border:1px solid var(--hki-line);border-radius:10px;padding:10px}
      .editor fieldset{border:1px solid var(--hki-line);border-radius:12px;margin:0;padding:12px;min-width:0}
      .editor legend{font-size:13px;font-weight:650}
      .editor .check-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;max-height:180px;overflow:auto}
      .editor .check-list label,.editor .inline-check{display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}
      .editor input[type=checkbox]{accent-color:var(--hki-accent)}
      .editor .days{display:flex;flex-wrap:wrap;gap:6px}
      .editor .days label{display:flex;align-items:center;gap:3px;font-size:12px}
      .editor-footer{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap}
      .editor .save{background:var(--primary-text-color);color:var(--card-background-color);border-radius:11px;padding:10px 14px;font-weight:650}
      .editor .delete{color:var(--hki-alert);margin-right:auto}
      .editor-error,.error{font-size:13px;color:var(--hki-alert)}
      .error:not(:empty){margin-top:12px}
      .scheduler-dialog{width:min(690px,calc(100vw - 28px))}
      .scheduler-dialog .hero-sub{margin-top:9px}
      .nav{display:none}
      .lab-note{margin-top:26px;font-size:11px;color:var(--hki-muted);text-align:center;opacity:.75}
      @keyframes reveal{from{opacity:0;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}}
      @media(hover:hover){.header-actions .round:hover,.small-action:hover,.details:hover,.entity-detail:hover,.profile-item:hover{background:color-mix(in srgb,var(--hki-accent) 9%,var(--hki-surface))}.tile:hover,.info-tile:not(:disabled):hover,.quick-row:hover{border-color:color-mix(in srgb,var(--hki-accent) 30%,var(--hki-line));transform:translateY(-1px)}}
      .toggle:active,.quick:active,.round:active{transform:scale(.97)}
      @container(max-width:850px){.hki-section[data-width]{grid-column:span 12}.sections-layout{gap:23px}.tiles{grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr))}}
      @container(max-width:480px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.info-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.quick-list{gap:8px}.quick-row .quick{padding:8px;gap:6px}.quick-row .quick ha-icon{width:30px;height:30px;--mdc-icon-size:18px}.quick-row .edit{padding:5px}.tile .toggle{min-height:110px;padding:12px}.info-tile{min-height:110px;padding:12px}.info-value{font-size:25px}.section-title h2{font-size:17px}}
      @media(max-width:750px){.header{padding:9px 12px;flex-direction:column;align-items:flex-start;gap:9px}.header-actions{justify-content:flex-start;gap:6px}.header-actions .round{width:32px;height:32px;flex-basis:32px}.header-panel{right:12px}.shell{padding:18px 12px 30px}.schedule-row{grid-template-columns:48px minmax(0,1fr) auto auto;gap:6px;padding:9px}.schedule-time{font-size:15px}}
      @media(max-width:360px){.quick-list{grid-template-columns:1fr}}
      .layout-editor{width:min(760px,calc(100vw - 24px))}
      .layout-editor .hero-sub{margin:8px 0 16px}
      .layout-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
      .layout-list{display:grid;gap:10px}
      .layout-section{border:1px solid var(--hki-line);border-radius:14px;padding:12px;background:var(--hki-surface)}
      .layout-heading{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .layout-heading strong{flex:1;min-width:100px;overflow-wrap:anywhere}
      .layout-controls{display:flex;flex-wrap:wrap;gap:5px}
      .layout-controls button{padding:7px;display:grid;place-items:center;border:1px solid var(--hki-line);border-radius:9px}
      .layout-controls ha-icon{--mdc-icon-size:18px}
      .layout-card-list{display:grid;gap:6px;margin:10px 0}
      .layout-card-row{display:flex;align-items:center;gap:8px;padding:8px;border-radius:10px;background:var(--hki-soft);font-size:13px}
      .layout-card-row span{flex:1;overflow-wrap:anywhere}
      .layout-description{font-size:12px;color:var(--hki-muted);margin:8px 0}
      .layout-editor .editor-footer{margin-top:16px}
      .layout-subeditor{width:min(500px,calc(100vw - 24px))}
      .catalog{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
      .catalog-card{border:1px solid var(--hki-line);border-radius:14px;padding:13px;display:grid;gap:7px;min-height:100px}
      .catalog-card ha-icon{color:var(--hki-accent);--mdc-icon-size:24px}
      .catalog-card small{color:var(--hki-muted);font-size:12px}
      .range-card,.presence-card{border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface);padding:15px;display:grid;gap:12px;box-shadow:var(--hki-shadow)}
      .range-title{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--hki-muted)}
      .range-title ha-icon{color:var(--hki-accent)}
      .range-value{font-size:25px;font-weight:700;letter-spacing:-.04em}
      .range-card input{width:100%;accent-color:var(--hki-accent)}
      .presence-card{display:flex;align-items:center;min-height:100px}
      .presence-avatar{width:46px;height:46px;display:grid;place-items:center;border-radius:50%;background:var(--hki-soft);overflow:hidden;flex-shrink:0}
      .presence-avatar img{width:100%;height:100%;object-fit:cover}
      .presence-name{font-weight:650;font-size:14px}
      .presence-state{font-size:12px;color:var(--hki-muted);margin-top:4px}
      .presence-card[data-home="true"] .presence-state{color:var(--hki-success)}
      @media(max-width:420px){.catalog{gap:7px}.layout-controls button{padding:5px}}
      .advanced-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:12px}
      .advanced-card{min-width:0;display:grid;align-content:start;gap:14px;padding:16px;background:var(--hki-surface);border:1px solid var(--hki-line);border-radius:var(--hki-radius);box-shadow:var(--hki-shadow)}
      .advanced-head{display:flex;align-items:center;gap:10px;min-width:0}
      .advanced-symbol{width:42px;height:42px;border-radius:13px;background:var(--hki-soft);display:grid;place-items:center;flex-shrink:0;color:var(--hki-muted)}
      .advanced-symbol ha-icon{--mdc-icon-size:24px}
      .advanced-card[data-active="true"] .advanced-symbol{background:color-mix(in srgb,var(--hki-accent) 15%,var(--hki-surface));color:var(--hki-accent)}
      .advanced-labels{flex:1;min-width:0;overflow-wrap:anywhere;display:grid;gap:3px}
      .advanced-name{font-size:15px;font-weight:650}
      .advanced-state,.advanced-hint{color:var(--hki-muted);font-size:12px}
      .advanced-more{padding:9px;color:var(--hki-muted);border-radius:10px}
      .advanced-body{display:grid;gap:12px}
      .advanced-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .advanced-value{font-size:30px;font-weight:680;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
      .advanced-control{display:grid;gap:7px;min-width:0}
      .advanced-control-label{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--hki-muted)}
      .advanced-control input[type=range]{width:100%;margin:0;accent-color:var(--hki-accent)}
      .advanced-control select,.advanced-control input[type=number]{min-width:0;width:100%;font:inherit;color:var(--primary-text-color);background:var(--hki-soft);border:1px solid var(--hki-line);border-radius:10px;padding:9px}
      .advanced-control input[type=color]{height:38px;width:100%;border:1px solid var(--hki-line);background:var(--hki-soft);border-radius:10px;padding:3px;cursor:pointer}
      .advanced-buttons{display:flex;gap:7px;flex-wrap:wrap}
      .advanced-buttons button,.advanced-command{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:9px;border-radius:11px;background:var(--hki-soft);font-size:12px;font-weight:650}
      .advanced-command[aria-pressed=true]{color:var(--primary-text-color);background:color-mix(in srgb,var(--hki-accent) 13%,var(--hki-surface))}
      .advanced-buttons ha-icon{--mdc-icon-size:19px}
      .advanced-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .advanced-error{font-size:12px;color:var(--hki-alert);overflow-wrap:anywhere}
      .camera-frame{position:relative;display:grid;place-items:center;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:var(--hki-soft)}
      .camera-frame img{width:100%;height:100%;object-fit:contain;position:absolute;inset:0}
      .camera-placeholder{display:grid;justify-items:center;gap:8px;font-size:12px;color:var(--hki-muted);text-align:center;padding:12px}
      .camera-placeholder ha-icon{--mdc-icon-size:30px}
      .camera-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
      .camera-footer span{font-size:11px;color:var(--hki-muted)}
      .demo-banner{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 22px;padding:14px 16px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface)}
      .demo-banner>ha-icon{color:var(--hki-accent);--mdc-icon-size:26px}
      .demo-banner-copy{flex:1;min-width:150px;display:grid;gap:4px}
      .demo-banner-copy strong{font-size:14px}
      .demo-banner-copy span{font-size:12px;color:var(--hki-muted);line-height:1.4}
      .demo-missing{grid-column:span 12;padding:12px;border:1px dashed var(--hki-line);border-radius:12px;color:var(--hki-muted);font-size:13px}
      .nav{display:flex;position:sticky;bottom:10px;z-index:2;max-width:510px;margin:26px auto 0;padding:5px;gap:4px;border:1px solid var(--hki-line);border-radius:var(--hki-nav-radius,18px);background:var(--hki-nav-background,var(--hki-surface));backdrop-filter:var(--hki-glass);-webkit-backdrop-filter:var(--hki-glass);box-shadow:var(--hki-shadow)}
      .nav a{display:flex;align-items:center;justify-content:center;flex:1;min-width:0;gap:7px;padding:11px 8px;border-radius:12px;color:var(--hki-muted);text-decoration:none;font-size:12px;font-weight:650}
      .nav a.active{background:var(--hki-soft);color:var(--primary-text-color)}
      .nav ha-icon{--mdc-icon-size:19px;flex-shrink:0}
      .nav a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      :host(:fullscreen){overflow:auto;background:var(--primary-background-color);color:var(--primary-text-color)}
      :host(:fullscreen) .header{position:sticky;top:0;z-index:4}
      .layout-editor{width:min(1120px,calc(100vw - 24px))}
      .studio-preview{margin:0 auto 12px;width:100%;transition:max-width .15s}
      .studio-preview[data-device=tablet]{max-width:680px}.studio-preview[data-device=phone]{max-width:340px}
      .studio-preview[data-device=phone] .layout-preview-cell{grid-column:span 12}
      .studio-preview[data-device=tablet] .layout-preview-cell[data-width=third]{grid-column:span 6}
      .editor textarea{width:100%;min-height:110px;font:inherit;color:var(--primary-text-color);background:var(--hki-soft);border:1px solid var(--hki-line);border-radius:10px;padding:10px}
      .layout-card-row{flex-wrap:wrap}
      .managed-grid{grid-auto-flow:row}
      .native-card-host[data-span=wide],.managed-grid>[data-span=wide]{grid-column:1/-1}
      .layout-handle{cursor:grab;color:var(--hki-muted);padding:5px;display:grid;place-items:center;touch-action:none}
      .layout-handle:active{cursor:grabbing}
      .layout-drop{outline:2px dashed var(--hki-accent);outline-offset:2px}
      .layout-preview{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:7px;padding:10px;margin-bottom:12px;border:1px solid var(--hki-line);border-radius:12px;background:var(--hki-soft)}
      .layout-preview-cell{grid-column:span 12;min-width:0;padding:10px;background:var(--hki-surface);border:1px solid var(--hki-line);border-radius:9px;font-size:11px;overflow-wrap:anywhere;display:grid;gap:5px}
      .layout-preview-cell[data-width="half"]{grid-column:span 6}.layout-preview-cell[data-width="third"]{grid-column:span 4}.layout-preview-cell[data-width="two-thirds"]{grid-column:span 8}
      .layout-preview-cell small{color:var(--hki-muted)}
      .extra-meta{font-size:13px;color:var(--hki-muted);overflow-wrap:anywhere}
      .extra-meta strong{color:var(--primary-text-color)}
      .extra-list{display:grid;gap:7px;max-height:230px;overflow:auto}
      .extra-list-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px;border-radius:10px;background:var(--hki-soft);font-size:12px;overflow-wrap:anywhere}
      .extra-list-row span:last-child{color:var(--hki-muted);text-align:right}
      .extra-chart{width:100%;height:auto;min-height:84px;display:block;color:var(--hki-accent)}
      .room-image{width:100%;height:100px;object-fit:cover;border-radius:11px}
      .extra-note{font-size:12px;color:var(--hki-muted)}
      .catalog-search{margin-top:12px;width:100%;padding:10px;border:1px solid var(--hki-line);border-radius:10px;background:var(--hki-soft);color:var(--primary-text-color);font:inherit}
      .nav[data-placement="hidden"]{display:none}
      :host(:fullscreen) .nav[data-placement="hidden"]{display:flex}
      .nav[data-placement="top"]{position:static;margin:0 auto 20px}
      :host([data-density="compact"]) .tile .toggle{min-height:96px;padding:10px}
      :host([data-density="compact"]) .advanced-card{padding:12px;gap:10px}
      :host([data-density="compact"]) .sections-layout{gap:17px 12px}
      :host([data-density="compact"]) .info-tile{min-height:96px;padding:10px}
      .page-manager-list{display:grid;gap:8px;margin:12px 0}
      .page-manager-row{display:flex;align-items:center;gap:8px;padding:10px;border:1px solid var(--hki-line);border-radius:11px}
      .page-manager-row strong{flex:1;overflow-wrap:anywhere}
      .page-links{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 20px}
      .page-links a{display:flex;align-items:center;gap:6px;border:1px solid var(--hki-line);border-radius:11px;padding:8px 11px;text-decoration:none;color:var(--primary-text-color);font-size:12px;background:var(--hki-surface)}
      .page-links a[aria-current=page]{color:var(--primary-text-color);background:var(--hki-soft)}
      .page-links ha-icon{--mdc-icon-size:18px}
      .native-card-host{min-width:0;--ha-card-border-radius:var(--hki-radius);--ha-picture-card-background-color:var(--hki-picture-background);--ha-picture-card-text-color:var(--hki-picture-text)}
      .setup-summary{display:grid;gap:7px;max-height:300px;overflow:auto}
      .managed-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr));gap:12px;align-items:start}
      .managed-grid .native-card-host{min-width:0;align-self:start}
      .managed-grid .native-card-host> *{display:block;width:100%}
      .managed-fallback{display:flex;align-items:center;gap:12px;width:100%;padding:14px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface)}
      .managed-fallback .advanced-labels{flex:1}
      .advanced-grid{align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(285px,100%),1fr))}
      .advanced-card{align-self:start}
      .managed-grid[data-kind="climate"]{grid-template-columns:repeat(auto-fill,minmax(min(290px,100%),1fr))}
      .managed-grid[data-kind="light"],.managed-grid[data-kind="cover"],.managed-grid[data-kind="vacuum"],.managed-grid[data-kind="media_player"]{grid-template-columns:repeat(auto-fill,minmax(min(270px,100%),1fr))}
      @media(max-width:600px){.managed-grid,.managed-grid[data-kind]{grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr))}}
      .search-results{display:grid;gap:6px;max-height:52vh;overflow:auto;margin-top:12px}
      .search-result{display:flex;align-items:center;gap:10px;padding:12px;border:1px solid var(--hki-line);border-radius:12px;width:100%;min-width:0}
      .search-result:hover{background:var(--hki-soft)}
      .search-result .advanced-labels{flex:1}
      .search-result .advanced-state{overflow-wrap:anywhere}
      .quick-feedback{grid-column:1/-1;font-size:12px;color:var(--hki-muted);overflow-wrap:anywhere}
      .quick-feedback[data-error=true]{color:var(--hki-alert)}
      .quick-action-wrapper{display:grid;align-content:start;gap:5px;min-width:0}
      .studio-workspace{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px;align-items:start}
      .studio-canvas{min-width:0;position:sticky;top:0;max-height:68vh;overflow:auto}
      .studio-canvas .layout-preview-cell{display:block;min-width:0;padding:8px}
      .studio-card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:7px;margin-top:8px}
      .studio-card{position:relative;min-width:0;border:1px solid var(--hki-line);border-radius:11px;overflow:hidden}
      .studio-card[data-span=wide]{grid-column:1/-1}
      .studio-card-body{padding:5px;min-height:42px;--ha-card-border-radius:var(--hki-radius)}
      .studio-card-body[inert]{pointer-events:none}
      .studio-card-head{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:5px 7px;font-size:11px;color:var(--hki-muted)}
      .studio-card-head span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .studio-card-head button{padding:3px}
      .studio-preview[data-device=phone] .studio-card-grid{grid-template-columns:1fr}
      .studio-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
      .studio-canvas .layout-preview-cell strong{display:block}
      @media(max-width:850px){.studio-workspace{grid-template-columns:1fr}.studio-canvas{position:static;max-height:none}}
      .health-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}
      .health-stat{display:grid;gap:4px;padding:12px;border:1px solid var(--hki-line);border-radius:12px;background:var(--hki-soft);min-width:0;font-size:12px}
      .health-stat strong{font-size:23px;font-variant-numeric:tabular-nums}
      .health-list{display:grid;gap:7px;max-height:48vh;overflow:auto;margin-top:12px}
      .health-item{display:flex;align-items:center;gap:10px;padding:11px;border:1px solid var(--hki-line);border-radius:12px;width:100%}
      .health-item .advanced-labels{flex:1}
      .health-item[data-kind="alarm"]>ha-icon{color:var(--hki-alert)}
      .health-item[data-kind="battery"]>ha-icon{color:var(--warning-color,#b87b00)}
      .health-item[data-kind="offline"]>ha-icon{color:var(--hki-muted)}
      .health-empty{padding:18px;border:1px solid var(--hki-line);border-radius:12px;text-align:center;color:var(--hki-muted)}
      .studio-section-head{display:flex;gap:4px;align-items:center;margin-bottom:5px}
      .studio-section-head strong{flex:1;min-width:0;overflow-wrap:anywhere}
      .studio-section-head select{max-width:90px;font-size:11px;padding:3px}
      .studio-history-status{font-size:12px;color:var(--hki-muted);align-self:center}
      .studio-card-head .layout-handle,.studio-section-head .layout-handle{padding:2px}
      .room-overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:10px;margin-bottom:20px}
      .room-overview a{display:flex;align-items:center;gap:12px;padding:14px;background:var(--hki-surface);border:1px solid var(--hki-line);border-radius:var(--hki-radius);box-shadow:var(--hki-shadow);text-decoration:none;color:var(--primary-text-color);min-width:0}
      .room-overview a>ha-icon:first-child{color:var(--hki-accent);--mdc-icon-size:26px}
      .room-overview .advanced-labels{flex:1;min-width:0}
      .room-overview .advanced-state{white-space:normal}
      .room-overview .room-alert{color:var(--hki-alert)}
      .device-launch{min-height:80px;text-align:left;box-shadow:var(--hki-shadow)}
      .device-launch .advanced-symbol{color:var(--hki-accent)}
      .device-popup-dialog{width:min(510px,calc(100vw - 24px))}
      .device-popup-dialog .managed-grid{margin-top:12px}
      .setup-card{display:flex;align-items:center;gap:12px;padding:16px;margin-bottom:18px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface)}
      .setup-card>div{flex:1;min-width:0}
      .setup-card p{color:var(--hki-muted);font-size:12px;margin-top:4px}
      @media(max-width:600px){.setup-card{flex-wrap:wrap}}
      .tile,.quick-row,.info-tile,.advanced-card,.setup-card,.room-overview a,.device-launch{backdrop-filter:var(--hki-glass);-webkit-backdrop-filter:var(--hki-glass)}
      @media(prefers-reduced-transparency:reduce){.tile,.quick-row,.info-tile,.advanced-card,.setup-card,.room-overview a,.device-launch,.nav,.header{backdrop-filter:none;-webkit-backdrop-filter:none;background:var(--card-background-color,var(--primary-background-color))}}
      .settings-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(255px,100%),1fr));gap:12px;margin:12px 0}
      .settings-group{padding:14px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);min-width:0;background:var(--hki-soft)}
      .settings-group-title{display:flex;align-items:center;gap:8px;font-weight:650;font-size:15px;margin-bottom:8px}
      .settings-group-title ha-icon{color:var(--hki-accent)}
      .settings-group .profile-item{background:var(--hki-panel);margin:5px 0;min-height:44px}
      .settings-group .profile-item span{flex:1}
      :host([data-device-profile="phone"]) .shell{max-width:680px;padding-inline:12px}
      :host([data-device-profile="phone"]) .sections-layout>.hki-section{grid-column:1/-1}
      :host([data-device-profile="wall"]) .header-actions .round{width:44px;height:44px;flex-basis:44px}
      :host([data-device-profile="wall"]) .tile .toggle{min-height:132px;padding:18px}
      :host([data-device-profile="wall"]) .info-tile{min-height:132px}
      :host([data-device-profile="wall"]) .small-action,:host([data-device-profile="wall"]) .nav a{min-height:48px}
      :host([data-device-profile="wall"]) .advanced-buttons button{min-height:48px}
      :host([data-device-profile="wall"]) .section-title h2{font-size:20px}
      .energy-overview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
      .energy-stat{display:flex;flex-direction:column;gap:8px;min-width:0;padding:16px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-soft)}
      .energy-stat ha-icon{color:var(--hki-accent)}
      .energy-stat strong{font-size:clamp(18px,4vw,27px);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;letter-spacing:-.03em}
      .energy-stat span{font-size:12px;color:var(--hki-muted);overflow-wrap:anywhere}
      .energy-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .energy-history{margin-top:12px;min-height:60px;border-radius:var(--hki-radius);overflow:hidden}
      .energy-history .extra-chart{width:100%;height:auto;color:var(--hki-accent)}
      .energy-history .extra-note{padding:9px}
      .room-floor{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:10px}
      .room-floor>h2{grid-column:1/-1;font-size:17px;margin:12px 0 2px;color:var(--primary-text-color)}
      .room-floor a{min-height:64px}
      .editor .widget-head{position:sticky;top:0;background:var(--hki-panel);padding:5px 0;z-index:2}
      .editor .editor-footer{position:sticky;bottom:0;background:var(--hki-panel);padding:8px 0;z-index:2}
      .layout-controls button{min-width:36px;min-height:36px}
      .profile-item,.search-result,.health-item{min-height:44px}
      @media(pointer:coarse){.header-actions .round{width:44px;height:44px;flex-basis:44px}.layout-controls button,.small-action,.panel-close{min-width:44px;min-height:44px}.layout-handle{display:none}.studio-card-head button,.studio-section-head button{min-height:44px;min-width:44px}}
      @media(max-width:600px){.layout-heading,.layout-card-row{flex-wrap:wrap}.layout-controls{justify-content:flex-start}.editor{padding:14px}.studio-card-head{flex-wrap:wrap}}
      .picker-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
      .picker-search{width:100%;margin-top:12px}
      .picker-list{display:grid;gap:6px;max-height:42dvh;overflow:auto;overscroll-behavior:contain;padding:2px}
      .picker-row{display:flex!important;align-items:center;gap:10px;padding:10px;border:1px solid var(--hki-line);border-radius:var(--hki-control);min-height:48px;background:var(--hki-soft);cursor:pointer}
      .editor .picker-row input[type=checkbox],.editor .picker-row input[type=radio]{flex:0 0 auto;width:20px;height:20px;margin:0;padding:0;accent-color:var(--hki-accent)}
      .picker-row ha-icon{flex-shrink:0;color:var(--hki-accent)}
      .picker-label{display:grid;gap:3px;flex:1;min-width:0;overflow-wrap:anywhere}
      .picker-row small,.picker-summary{color:var(--hki-muted);font-size:12px;overflow-wrap:anywhere}
      .picker-row:has(input:checked){outline:2px solid var(--hki-accent);outline-offset:-2px}
      .picker-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
      .picker-tools .small-action{min-height:44px}
      .picker-group{font-size:13px;font-weight:650;margin:9px 0 2px}
      .icon-picker-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:6px;max-height:45dvh;overflow:auto}
      .icon-picker-grid button{display:grid;justify-items:center;gap:6px;min-height:64px;padding:8px;border:1px solid var(--hki-line);border-radius:var(--hki-control);overflow-wrap:anywhere;font-size:11px;background:var(--hki-soft)}
      .icon-picker-grid ha-icon{--mdc-icon-size:26px}
      .advanced-options{border:1px solid var(--hki-line);border-radius:var(--hki-control);padding:10px}
      .advanced-options summary{cursor:pointer;font-weight:650;padding:6px;min-height:40px}
      .advanced-options[open]>*:not(summary){margin-top:10px}
      @media(max-width:480px){.picker-filters{grid-template-columns:1fr}}
      .header-custom-list{display:grid;gap:8px;margin:12px 0}
      .header-custom-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px;border:1px solid var(--hki-line);border-radius:var(--hki-control)}
      .header-custom-label{flex:1;min-width:120px;display:flex;align-items:center;gap:8px}
      .header-custom-row .layout-controls button{min-width:44px;min-height:44px}
      .header-custom-row label{display:flex;align-items:center;gap:6px}
      :host([data-header-size="large"]) .header-actions .round{width:44px;height:44px;flex-basis:44px}
      :host([data-header-size="large"]) .header-actions .round ha-icon{--mdc-icon-size:22px}
      .setup-wizard{width:min(780px,calc(100vw - 24px))}
      .wizard-progress{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}
      .wizard-step{padding:9px 5px;border:1px solid var(--hki-line);border-radius:var(--hki-control);font-size:12px;text-align:center;overflow-wrap:anywhere}
      .wizard-step[aria-current=step]{border-color:var(--hki-accent);background:var(--hki-soft);font-weight:700}
      .wizard-step strong{display:block;font-size:15px;margin-bottom:3px}
      .wizard-body{display:grid;gap:14px;min-width:0}
      .wizard-body>h3{margin:0;font-size:20px}
      .wizard-room{display:grid;gap:8px;padding:12px;border:1px solid var(--hki-line);border-radius:var(--hki-control)}
      .wizard-room .wizard-room-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      .wizard-room-top label{flex:1;min-width:130px}
      .wizard-room-top .small-action,.wizard-body .small-action{min-height:44px}
      .wizard-preview-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .wizard-preview-card{border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-soft);padding:12px;display:grid;gap:8px;min-width:0}
      .wizard-preview-card strong,.wizard-preview-card small{overflow-wrap:anywhere}
      .wizard-preview-card .preview-entity{display:flex;align-items:center;gap:7px;min-width:0;font-size:12px;overflow-wrap:anywhere}
      .wizard-preview-card ha-icon{flex-shrink:0;--mdc-icon-size:18px}
      .wizard-note{border-left:3px solid var(--hki-accent);padding:8px 12px;color:var(--hki-muted);font-size:13px;line-height:1.5}
      @media(max-width:480px){.wizard-preview-grid{grid-template-columns:1fr}.wizard-progress{gap:4px}.wizard-step{font-size:11px}}
      .header-auto-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
      .header-auto-row{display:grid;gap:8px;align-content:start;padding:12px;border:1px solid var(--hki-line);border-radius:var(--hki-control);min-width:0;background:var(--hki-soft)}
      .header-auto-row .preview-entity{display:flex;align-items:center;gap:8px;overflow-wrap:anywhere}
      .header-auto-row details summary{cursor:pointer;min-height:32px;font-size:13px;font-weight:600}
      .header-auto-row ul{margin:4px 0;padding-left:22px;max-height:180px;overflow:auto;overflow-wrap:anywhere;font-size:12px}
      .header-auto-summary{font-size:13px;color:var(--hki-muted);line-height:1.5}
      @media(max-width:600px){.header-auto-grid{grid-template-columns:1fr}}
      @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
    `;
    const shell=this.el('main','shell');
    const header=this.el('div','header');
    const heading=this.el('div');
    this.date=this.el('div','date');
    this._headingEl=this.el('h1');
    heading.append(this._headingEl,this.date);
    const actions=this.el('div','header-actions');this._headerActions=actions;
    this._headerBadges=[];
    this._headerPanel=this.el('div','header-panel');
    this._headerPanel.hidden=true;
    this._openHeader=null;
    for(const entry of (this.config.header_badges || [])){
      const btn=this.el('button','round');
      btn.type='button';
      const glyph=this.icon(entry.icon || 'mdi:circle-outline');
      btn.append(glyph);
      const badge=this.el('span','bubble');
      badge.hidden=true;
      btn.append(badge);
      btn.setAttribute('aria-label',entry.name || 'Stato');
      btn.setAttribute('aria-expanded','false');
      btn.dataset.headerKey='badge:'+entry.name;btn.dataset.headerLabel=entry.name;btn.dataset.defaultIcon=entry.icon||'mdi:circle-outline';
      const item={entry,btn,badge,glyph};
      btn.addEventListener('click',()=>this.showHeaderPanel(item.entry,btn));
      actions.append(btn);
      this._headerBadges.push(item);
    }
    const search=this.el('button','round');search.type='button';search.title='Cerca dispositivi';search.setAttribute('aria-label','Cerca dispositivi');search.append(this.icon('mdi:magnify'));search.addEventListener('click',()=>this.openDeviceSearch());search.dataset.headerKey='action:search';search.dataset.headerLabel='Ricerca';search.dataset.defaultIcon='mdi:magnify';actions.append(search);
    const health=this.el('button','round');health.type='button';health.title='Stato della casa';health.setAttribute('aria-label','Stato della casa');
    health.append(this.icon('mdi:bell-outline'));this._healthBadge=this.el('span','bubble');this._healthBadge.hidden=true;health.append(this._healthBadge);
    health.addEventListener('click',()=>this.openHealthCenter());this._healthBtn=health;health.dataset.headerKey='action:health';health.dataset.headerLabel='Segnalazioni';health.dataset.defaultIcon='mdi:bell-outline';actions.append(health);
    const energy=this.el('button','round');energy.type='button';energy.title='Energia';energy.setAttribute('aria-label','Energia');energy.append(this.icon('mdi:flash-outline'));energy.addEventListener('click',()=>this.openEnergyCenter());energy.dataset.headerKey='action:energy';energy.dataset.headerLabel='Energia';energy.dataset.defaultIcon='mdi:flash-outline';actions.append(energy);
    const favorites=this.el('button','round');favorites.type='button';favorites.title='Preferiti personali';favorites.setAttribute('aria-label','Preferiti personali');favorites.append(this.icon('mdi:star-outline'));favorites.addEventListener('click',()=>this.openFavorites());favorites.dataset.headerKey='action:favorites';favorites.dataset.headerLabel='Preferiti';favorites.dataset.defaultIcon='mdi:star-outline';actions.append(favorites);
    const profile=this.el('button','round profile-round');
    profile.type='button';
    this._profileInitial=this.el('span','','?');
    profile.append(this._profileInitial);
    profile.setAttribute('aria-label','Profilo');
    profile.setAttribute('aria-expanded','false');
    profile.addEventListener('click',()=>this.showHeaderPanel({name:'Profilo',profile:true},profile));
    this._profileBtn=profile;
    profile.dataset.headerKey='profile';actions.append(profile);
    this._headerDefaultOrder=Array.from(actions.children,x=>x.dataset.headerKey);
    header.append(heading,actions,this._headerPanel);
    header.addEventListener('keydown',e=>{if(e.key==='Escape' && this._openHeader){e.preventDefault();this.closeHeaderPanel(true);}});
    this._scheduleList=null;
    this._schedulerDialog=null;
    this._shell=shell;
    this._pageLinks=this.el('div','page-links');this._pageLinks.hidden=true;
    this._sectionsRoot=this.el('div');
    shell.append(this._pageLinks,this._sectionsRoot);
    this.renderSections();
    this.error=this.el('div','error');
    this.error.setAttribute('role','status');
    this._widgetSnapshot=null;
    shell.append(this.error);
    const nav=this.el('nav','nav');
    for (const entry of (this.config.navigation || [])) {
      if (!/^\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(entry.path || '')) continue;
      const path=this.config.portable_dashboard?this.dashboardPath(entry.path.split('/').pop()):entry.path;
      const link=this.el('a', path === location.pathname ? 'active' : '');
      link.href=this.withChrome(path);
      if(path === location.pathname) link.setAttribute('aria-current','page');
      link.append(this.icon(entry.icon || 'mdi:apps'),this.el('span','',entry.name || entry.path));
      nav.append(link);
    }
    this._nav=nav;
    shell.append(nav);if(!this.config.portable_dashboard)shell.append(this.el('div','lab-note','HKI Development · Ambiente di simulazione'));
    this.shadowRoot.append(style,header,shell);
    this.applyPreferences();this.renderPageLinks();
    shell.addEventListener('pointerdown',()=>this.closeHeaderPanel());
  }
  defaultSections(){
    if(this.layoutKey().startsWith('page_'))return [];
    const defaults=JSON.parse(JSON.stringify(Array.isArray(this.config.sections)?this.config.sections:[{title:this.config.section || 'Preferiti',type:'entities',entities:this.config.entities}]));
    return this.layoutKey()==='demo'?this.demoDefaults(defaults):defaults;
  }
  demoCandidates(kind){
    return (this._demoIds || []).filter(id=>id.startsWith(kind+'.') && this._hass?.states[id]).map(id=>this._hass.states[id]).sort((a,b)=>a.entity_id.localeCompare(b.entity_id));
  }
  demoDefaults(defaults){
    const byCapability=(kind,score,limit)=>this.demoCandidates(kind).sort((a,b)=>score(b.attributes || {},b)-score(a.attributes || {},a)||a.entity_id.localeCompare(b.entity_id)).slice(0,limit);
    const selection=[
      ['climate','Climatizzazione avanzata','mdi:air-conditioner',byCapability('climate',a=>[1,2,8,16,32].filter(f=>this.advancedFeature(a,f)).length,2)],
      ['cover','Tapparelle e tende','mdi:blinds',byCapability('cover',a=>(this.advancedFeature(a,4)?4:0)+(this.advancedFeature(a,128)?2:0)+(this.advancedFeature(a,8)?1:0),2)],
      ['light','Illuminazione avanzata','mdi:lightbulb-on-outline',byCapability('light',a=>{const c=this.lightCaps(a);return (c.rgb?8:0)+(c.kelvin?4:0)+(c.brightness?2:0)+(a.effect_list?.length?1:0);},3)],
      ['camera','Telecamere','mdi:cctv',byCapability('camera',a=>a.entity_picture?1:0,2)],
      ['media_player','Media Player','mdi:music',byCapability('media_player',a=>Number(a.supported_features||0)?1:0,2)],
      ['vacuum','Robot aspirapolvere','mdi:robot-vacuum',byCapability('vacuum',a=>Number(a.supported_features||0)?1:0,1)],
      ['alarm_control_panel','Sicurezza avanzata','mdi:shield-home-outline',this.demoCandidates('alarm_control_panel').slice(0,1)],
      ['calendar','Calendario','mdi:calendar-month-outline',this.demoCandidates('calendar').slice(0,1)]
    ];
    // Place advanced controls first, without changing Home or Menu defaults.
    const advanced=selection.filter(x=>x[3].length).map(([type,title,icon,states])=>({type,title,icon,width:'full',items:states.map(e=>({entity:e.entity_id}))}));
    const weather=this.demoCandidates('weather')[0];
    const sensor=this.demoCandidates('sensor').find(e=>e.attributes?.device_class==='humidity') || this.demoCandidates('sensor').find(e=>e.attributes?.unit_of_measurement);
    const info=defaults.find(x=>x.type==='info');
    if(info){
      if(weather)info.items.unshift({entity:weather.entity_id,name:'Meteo demo'});
      if(sensor)info.items.push({entity:sensor.entity_id});
    }
    const people=this.demoCandidates('person');
    const localPeople=Object.values(this._hass?.states || {}).filter(e=>e.entity_id.startsWith('person.'));
    const persons=(people.length?people:localPeople).slice(0,3);
    if(persons.length)defaults.push({type:'presence',title:'Presenza',icon:'mdi:account-group-outline',width:'half',items:persons.map(e=>({entity:e.entity_id}))});
    if(this._hass?.states['sensor.hki_lab_power'])defaults.push({type:'energy',title:'Energia demo',icon:'mdi:chart-line',width:'half',items:[{entity:'sensor.hki_lab_power'}]});
    if(this._hass?.states['group.hki_lab_room'])defaults.push({type:'room',title:'Stanze',icon:'mdi:floor-plan',width:'half',items:[{entity:'group.hki_lab_room'}]});
    defaults.push({type:'appliance',title:'Elettrodomestici demo',icon:'mdi:washing-machine',width:'half',items:[{entity:'input_boolean.lab_plug',name:'Presa elettrodomestico demo'}]});
    const bubble=this.demoCandidates('light').find(e=>this.lightCaps(e.attributes || {}).brightness);
    if(bubble)defaults.push({type:'light',title:'Esempio Bubble Card',renderer:'bubble',icon:'mdi:lightbulb',width:'half',items:[{entity:bubble.entity_id}]});
    const button=this.demoCandidates('light')[0];
    if(button)defaults.push({type:'light',title:'Confronto stili illuminazione',icon:'mdi:lightbulb-group-outline',width:'full',items:[{entity:button.entity_id,renderer:'auto',name:'Automatico / HKI accessibile'},{entity:button.entity_id,renderer:'button',name:'Button Card'},{entity:button.entity_id,renderer:'bubble',name:'Bubble Card'},{entity:button.entity_id,renderer:'native',name:'Tile nativa'}]});
    const camera=this.demoCandidates('camera')[0];
    if(camera)defaults.push({type:'camera',title:'Advanced Camera Card',icon:'mdi:cctv',width:'half',renderer:'advanced_camera',items:[{entity:camera.entity_id,span:'wide'}]});
    if(this._hass?.states['sensor.hki_lab_battery'])defaults.push({type:'info',title:'Test segnalazioni',icon:'mdi:battery-alert-outline',width:'half',items:[{entity:'sensor.hki_lab_battery',name:'Batteria virtuale'},{entity:'sensor.hki_lab_connection',name:'Connessione virtuale'}]});
    if(this._hass?.states['input_number.lab_battery'])defaults.push({type:'slider',title:'Simula livello batteria',icon:'mdi:battery',width:'half',items:[{entity:'input_number.lab_battery'}]});
    if(this._hass?.states['input_boolean.lab_offline'])defaults.push({type:'entities',title:'Simula dispositivo offline',icon:'mdi:lan-disconnect',width:'half',entities:['input_boolean.lab_offline']});
    defaults.push({type:'native',title:'Card Lovelace',icon:'mdi:cards-outline',width:'half',items:[{entity:'input_number.lab_temperature',native_type:'gauge',name:'Temperatura demo'}]});
    return [...advanced,...defaults];
  }
  renderSections(){
    if(!this._sectionsRoot)return;
    if(this._deviceDialog?.open)this._deviceDialog.close();
    this.tiles=[];this._infoTiles=[];this._specialTiles=[];this._advancedTiles=[];this._extraTiles=[];this._nativeTiles=[];this._devicePopupTiles=[];this._quickList=null;this._addQuick=null;
    const sections=this.el('div','sections-layout');
    const definitions=this._savedSections ?? this.defaultSections();
    if(this.config.portable_dashboard&&this.layoutKey()==='home'&&!definitions.length&&this._hass?.user?.is_admin){
      const welcome=this.el('section','hki-section');welcome.dataset.width='full';
      const actions=this.el('div','picker-tools');actions.append(this.smallAction('Configura la casa','mdi:auto-fix',()=>this.openFirstSetup()),this.smallAction('Configura manualmente','mdi:view-dashboard-edit-outline',()=>this.openLayoutEditor()),this.smallAction('Estensioni facoltative','mdi:puzzle-outline',()=>this.openDependencies()));
      welcome.append(this.el('h2','','Benvenuto in HKI'),this.el('p','hero-sub','Importa le stanze di Home Assistant oppure crea una dashboard personalizzata. Non servono YAML o estensioni per iniziare.'),actions);sections.append(welcome);
    }
    const isDemo=this.layoutKey()==='demo';
    const byId=new Map(this.config.entities.map(e=>[e.entity,e]));
    for(const section of definitions){
      if(section.hidden) continue;
      const panel=this.el('section','hki-section');
      panel.dataset.width=['half','third','two-thirds'].includes(section.width)?section.width:'full';
      const head=this.el('div','section-head');
      const heading=this.el('div','section-title');
      if(section.icon) heading.append(this.icon(section.icon));
      heading.append(this.el('h2','',section.title || 'Sezione'));
      head.append(heading);panel.append(head);
      if(section.type==='quick'){
        if(this._quickList) continue;
        this._addQuick=this.smallAction('Aggiungi','mdi:plus',()=>this.editQuickAction(null));
        head.append(this._addQuick);
        const surface=this.el('div','quick-surface');
        this._quickList=this.el('div','quick-list');
        surface.append(this._quickList);panel.append(surface);
      }else if(section.type==='info'){
        const grid=this.el('div','info-grid');
        for(const entry of (section.items || [])){
          const tile=this.el('button','info-tile');
          tile.type='button';
          tile.dataset.kind=entry.entity.startsWith('weather.')?'weather':'sensor';
          const top=this.el('div','info-top');
          const glyph=this.icon(entry.icon || 'mdi:information-outline');
          const label=this.el('span','',this.cardName(entry));
          top.append(glyph,label);
          const value=this.el('div','info-value','—');
          const sub=this.el('div','info-sub');
          tile.append(top,value,sub);
          tile.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true})));
          grid.append(tile);this._infoTiles.push({entry,tile,value,sub,glyph,label});
        }
        panel.append(grid);
      }else if(this.managedKind(section.type)){
        const grid=this.el('div','managed-grid');grid.dataset.kind=section.type;
        for(const entry of (section.items || [])){
          if(!this.accepts(section.type,entry.entity))continue;
          const renderer=entry.renderer || section.renderer || 'auto';
          if(entry.popup){this.buildDeviceLaunch(grid,section.type,entry,renderer);continue;}
          if(renderer==='hki'){
            if(['slider','presence'].includes(section.type))this.buildSpecial(grid,section.type,entry);
            else if(['climate','cover','light','camera'].includes(section.type))this.buildAdvanced(grid,section.type,entry);
            else this.buildExtra(grid,section.type,entry);
            if(grid.lastElementChild)grid.lastElementChild.dataset.span=entry.span || 'normal';
          }else this.buildManaged(grid,section.type,entry,renderer);
        }
        panel.append(grid);
      }else if(section.type==='native'){
        const grid=this.el('div','advanced-grid');
        for(const entry of (section.items || []))if(this.accepts('native',entry.entity))this.buildNative(grid,entry);
        panel.append(grid);
      }else if(['media_player','vacuum','alarm_control_panel','energy','calendar','room','appliance'].includes(section.type)){
        const grid=this.el('div','advanced-grid');
        for(const entry of (section.items || []))if(this.accepts(section.type,entry.entity))this.buildExtra(grid,section.type,entry);
        panel.append(grid);
      }else if(['climate','cover','light','camera'].includes(section.type)){
        const grid=this.el('div','advanced-grid');
        for(const entry of (section.items || [])){
          if(this.accepts(section.type,entry.entity))this.buildAdvanced(grid,section.type,entry);
        }
        panel.append(grid);
      }else if(['slider','presence'].includes(section.type)){
        const grid=this.el('div','info-grid');
        for(const entry of (section.items || [])){
          if(this.accepts(section.type,entry.entity)) this.buildSpecial(grid,section.type,entry);
        }
        panel.append(grid);
      }else if(section.type==='entities'){
        const entities=(section.entities || []).map(e=>typeof e==='string'?(byId.get(e)||{entity:e}):e).filter(e=>e && this.accepts('entities',e.entity));
        if(!entities.length) continue;
        const grid=this.el('div','tiles');
        grid.style.setProperty('--section-cols',String(Math.max(1,Math.min(entities.length,6,Number(section.columns)||4))));
        this.buildTiles(grid,entities);panel.append(grid);
      }else continue;
      if(section.popup && section.type!=='quick'){
        const content=panel.lastElementChild;content.hidden=true;
        const launch=this.el('button','managed-fallback');launch.type='button';launch.append(this.icon(section.icon || 'mdi:view-dashboard'),this.el('span','advanced-labels',section.title || 'Controlli'),this.icon('mdi:chevron-right'));
        launch.addEventListener('click',()=>{const dlg=this.dialog('scheduler-dialog',section.title || 'Controlli');content.hidden=false;dlg.append(content);dlg.addEventListener('close',()=>{content.hidden=true;panel.append(content);},{once:true});dlg.showModal();});panel.append(launch);
      }
      sections.append(panel);
    }
    if(!sections.children.length)sections.append(this.el('p','empty-note','Nessuna sezione visibile. Personalizza la dashboard dal profilo.'));
    this._sectionsRoot.replaceChildren();
    if(isDemo){
      const banner=this.el('div','demo-banner'),copy=this.el('div','demo-banner-copy');
      const count=this._demoIds.length;
      copy.append(this.el('strong','','HKI Playground'),this.el('span','',this._layoutError || (count?count+' entità Demo rilevate. Prova le card e apri il profilo per editor e Scheduler.':'Rilevamento dispositivi Demo: se mancano le card, aggiorna gli esempi dopo l’avvio di Home Assistant.')));
      banner.append(this.icon('mdi:flask-outline'),copy,this.smallAction('Aggiorna esempi','mdi:refresh',()=>this.loadLayout(true)));
      this._sectionsRoot.append(banner);
      const missing=['climate','cover','light','camera'].filter(kind=>!this.demoCandidates(kind).length);
      if(missing.length){
        const labels={climate:'climatizzazione',cover:'tapparelle',light:'luci',camera:'telecamere'};
        const notice=this.el('div','demo-missing','Entità demo non ancora disponibili: '+missing.map(x=>labels[x]).join(', ')+'.');
        sections.append(notice);
      }
    }
    if(this.layoutKey()==='home'&&this._sharedSections===null&&this._hass?.user?.is_admin&&!this._layoutError&&this._areas?.length){
      const setup=this.el('div','setup-card'),copy=this.el('div');
      copy.append(this.el('strong','','Configura la tua casa'),this.el('p','','Crea una Home e pagine delle stanze dalle aree di Home Assistant.'));
      setup.append(this.icon('mdi:auto-fix'),copy,this.smallAction('Configura','mdi:arrow-right',()=>this.openFirstSetup()));this._sectionsRoot.append(setup);
    }
    this._sectionsRoot.append(sections);
    this._widgetSnapshot=null;
  }
  accepts(kind,id){
    if(typeof id!=='string')return false;
    if(kind==='entities')return /^(input_boolean\.lab_|light\.|switch\.)/.test(id);
    if(['climate','cover','light','camera','media_player','vacuum','alarm_control_panel','calendar'].includes(kind))return id.startsWith(kind+'.');
    if(kind==='native')return /^[a-z0-9_]+\.[a-z0-9_]+$/.test(id);
    if(kind==='energy')return id.startsWith('sensor.');
    if(kind==='room')return id.startsWith('group.');
    if(kind==='appliance')return /^(sensor|binary_sensor|switch|select|number|input_boolean)\./.test(id);
    if(kind==='slider')return id.startsWith('input_number.');
    if(kind==='presence')return id.startsWith('person.');
    return kind==='info' && /^(sensor|binary_sensor|weather|input_number|person|input_boolean)\./.test(id);
  }
  extraSvg(tag,attrs={}){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node;
  }
  buildExtra(grid,kind,entry){
    const card=this.el('section','advanced-card'),head=this.el('div','advanced-head'),symbol=this.el('div','advanced-symbol');
    const def=this.catalog().find(x=>x.type===kind);
    symbol.append(this.icon(entry.icon || def?.icon || 'mdi:information-outline'));
    const labels=this.el('div','advanced-labels'),name=this.el('div','advanced-name',this.cardName(entry)),status=this.el('div','advanced-state','—');labels.append(name,status);
    const more=this.smallAction('Dettagli','mdi:dots-horizontal',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true})));
    head.append(symbol,labels,more);
    const body=this.el('div','advanced-body'),error=this.el('div','advanced-error');error.setAttribute('role','status');
    card.append(head,body,error);grid.append(card);
    const t={kind,entry,card,body,name,status,error,more,busy:false,lastFetch:0};
    this._extraTiles.push(t);
    const command=(label,icon,service,flag)=>({...this.advancedCommand(t,label,icon,()=>this.extraSend(t,service)),flag,service});
    const buttons=specs=>{const row=this.el('div','advanced-buttons');t.commands=specs.map(x=>command(...x));row.append(...t.commands.map(x=>x.btn));body.append(row);};
    t.value=this.el('div','advanced-value','—');t.meta=this.el('div','extra-meta');
    if(kind==='media_player'){
      body.append(t.meta);
      buttons([['Precedente','mdi:skip-previous','media_previous_track',16],['Riproduci','mdi:play','media_play',16384],['Pausa','mdi:pause','media_pause',1],['Successivo','mdi:skip-next','media_next_track',32],['Accendi','mdi:power','turn_on',128],['Spegni','mdi:power-off','turn_off',256]]);
      t.volume=this.advancedRange(t,'Volume','volume_set','volume_level','%',v=>v/100);
      t.source=this.advancedSelect(t,'Sorgente','select_source','source');
      t.mute=this.advancedCommand(t,'Muto','mdi:volume-off',()=>this.extraSend(t,'volume_mute',{is_volume_muted:!this._hass.states[entry.entity]?.attributes?.is_volume_muted}));body.append(t.mute.btn);
    }else if(kind==='vacuum'){
      body.append(t.value,t.meta);
      buttons([['Avvia','mdi:play','start',8192],['Pausa','mdi:pause','pause',4],['Stop','mdi:stop','stop',8],['Base','mdi:home-map-marker','return_to_base',16],['Trova','mdi:map-marker','locate',512]]);
      t.fan=this.advancedSelect(t,'Potenza','set_fan_speed','fan_speed');
    }else if(kind==='alarm_control_panel'){
      body.append(t.value,t.meta,this.smallAction('Apri tastierino e modalità','mdi:dialpad',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true}))));
    }else if(kind==='energy'||kind==='calendar'){
      body.append(t.value,t.meta);
      t.results=this.el('div',kind==='calendar'?'extra-list':'extra-chart-wrap');
      t.results.append(this.el('div','extra-note','Caricamento…'));body.append(t.results);
      body.append(this.smallAction('Aggiorna','mdi:refresh',()=>this.fetchExtra(t,true)));
    }else{
      if(kind==='room'&&typeof entry.picture==='string'&&/^\/local\/[a-zA-Z0-9_./ -]+$/.test(entry.picture)&&!entry.picture.includes('..')){
        const img=this.el('img','room-image');img.alt='';img.src=entry.picture;img.addEventListener('error',()=>img.remove(),{once:true});body.append(img);
      }
      body.append(t.value,t.meta);t.results=this.el('div','extra-list');body.append(t.results);
    }
  }
  async extraSend(t,service,data={}){
    if(t.busy || !this.advancedAvailable(this._hass?.states[t.entry.entity]))return;
    t.busy=true;t.error.textContent='';this.refreshExtra();
    try{await this._hass.callService(t.kind,service,{...data,entity_id:t.entry.entity});}
    catch(e){t.error.textContent=e.message || String(e);}
    finally{t.busy=false;this.refreshExtra();}
  }
  historyPoints(history){
    return (Array.isArray(history)?history:[]).filter(x=>x && x.state!=='' && x.state!==null && x.state!==undefined && Number.isFinite(Number(x.state))).map(x=>({time:Date.parse(x.last_changed || x.last_updated),value:Number(x.state)})).filter(x=>Number.isFinite(x.time)).sort((a,b)=>a.time-b.time);
  }
  async fetchExtra(t,force=false){
    if(t.fetching||(!force&&t.lastFetch&&Date.now()-t.lastFetch<300000))return;
    if(!this.advancedAvailable(this._hass?.states[t.entry.entity]))return;
    t.fetching=true;t.lastFetch=Date.now();t.error.textContent='';
    try{
      const now=new Date(),start=new Date(now.getTime()-(t.kind==='energy'?86400000:0)),end=new Date(now.getTime()+(t.kind==='calendar'?7*86400000:0));
      const id=encodeURIComponent(t.entry.entity);
      if(t.kind==='energy'){
        const data=await this._hass.callApi('GET','history/period/'+encodeURIComponent(start.toISOString())+'?filter_entity_id='+id+'&end_time='+encodeURIComponent(end.toISOString())+'&no_attributes');
        const points=this.historyPoints(data?.[0]);t.results.replaceChildren();
        if(!points.length){t.results.append(this.el('div','extra-note','Nessuno storico numerico disponibile.'));return;}
        const min=Math.min(...points.map(x=>x.value)),max=Math.max(...points.map(x=>x.value)),span=max-min||1;
        const svg=this.extraSvg('svg',{viewBox:'0 0 300 94',class:'extra-chart',role:'img','aria-label':'Andamento nelle ultime 24 ore'});
        const sampled=points.filter((_,i)=>i===0||i===points.length-1||i%Math.max(1,Math.ceil(points.length/600))===0);
        const xy=sampled.map(x=>[Math.max(6,Math.min(294,6+(x.time-start.getTime())/86400000*288)),82-(x.value-min)/span*68]);
        if(xy.length===1){svg.append(this.extraSvg('circle',{cx:xy[0][0],cy:xy[0][1],r:3,fill:'currentColor'}));}
        else svg.append(this.extraSvg('polyline',{points:xy.map(x=>x.join(',')).join(' '),fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}));
        t.results.append(svg,this.el('div','extra-note','Ultime 24 h · min '+min.toLocaleString('it-IT')+' · max '+max.toLocaleString('it-IT')));
      }else{
        const data=await this._hass.callApi('GET','calendars/'+id+'?start='+encodeURIComponent(start.toISOString())+'&end='+encodeURIComponent(end.toISOString()));
        const events=Array.isArray(data)?data:[];t.results.replaceChildren();
        for(const event of events.slice(0,30)){
          const date=event.start?.dateTime || event.start?.date || '';
          const label=date.length===10?new Date(date+'T12:00:00').toLocaleDateString('it-IT'):Number.isFinite(Date.parse(date))?new Date(date).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'}):'';
          const row=this.el('div','extra-list-row');row.append(this.el('span','',event.summary || 'Evento'),this.el('span','',label));t.results.append(row);
        }
        if(!events.length)t.results.append(this.el('div','extra-note','Nessun evento nei prossimi 7 giorni.'));
        t.meta.textContent=events.length+' eventi nei prossimi 7 giorni';
      }
    }catch(e){t.results.replaceChildren(this.el('div','extra-note','Dati non disponibili.'));t.error.textContent=e.message || String(e);}
    finally{t.fetching=false;}
  }
  refreshExtra(){
    for(const t of this._extraTiles || []){
      const e=this._hass.states[t.entry.entity],a=e?.attributes || {},available=this.advancedAvailable(e),enabled=available&&!t.busy;
      t.name.textContent=this.cardName(t.entry);t.more.disabled=!e;
      t.status.textContent=available?this.advancedLabel(e.state):'Non disponibile';
      t.card.dataset.active=String(available&&!['off','idle','docked','disarmed','closed'].includes(e.state));
      if(t.kind==='media_player'||t.kind==='vacuum'){
        for(const cmd of t.commands){const supported=this.advancedFeature(a,cmd.flag);cmd.btn.hidden=!supported;cmd.btn.disabled=!enabled||!supported;}
        if(t.kind==='media_player'){
          t.meta.textContent=[a.media_title,a.media_artist,a.media_album_name].filter(Boolean).join(' · ') || 'Nessun contenuto indicato';
          this.updateAdvancedRange(t.volume,enabled,this.advancedFeature(a,4),0,100,1,this.advancedNumber(a.volume_level)===null?null:Math.round(a.volume_level*100));
          this.updateAdvancedSelect(t.source,enabled,this.advancedFeature(a,2048)?a.source_list:[],a.source);
          t.mute.btn.hidden=!this.advancedFeature(a,8);t.mute.btn.disabled=!enabled;t.mute.btn.setAttribute('aria-pressed',String(!!a.is_volume_muted));t.mute.text.textContent=a.is_volume_muted?'Riattiva audio':'Muto';
        }else{
          t.value.textContent=this.advancedNumber(a.battery_level)===null?'—':a.battery_level+'%';
          t.meta.textContent='Batteria · '+(a.status || ({cleaning:'In pulizia',docked:'Alla base',returning:'Rientro alla base',paused:'In pausa'})[e?.state] || this.advancedLabel(e?.state) || '—');
          this.updateAdvancedSelect(t.fan,enabled,this.advancedFeature(a,32)?a.fan_speed_list:[],a.fan_speed);
        }
      }else if(t.kind==='alarm_control_panel'){
        const state=this.securityState(e?.state);t.value.textContent=state.label;t.meta.textContent='Gestione modalità e codice tramite Home Assistant.';
      }else if(t.kind==='energy'||t.kind==='calendar'){
        t.value.textContent=t.kind==='energy'?(available?e.state+(a.unit_of_measurement?' '+a.unit_of_measurement:''):'—'):'Agenda';
        if(t.kind==='energy')t.meta.textContent='Storico del sensore · 24 ore';
        if(!available&&!t.fetching)t.results.replaceChildren(this.el('div','extra-note','Entità non disponibile.'));
        if(available&&!t.lastFetch)this.fetchExtra(t);
      }else{
        t.value.textContent=available?this.advancedLabel(e.state)+(a.unit_of_measurement?' '+a.unit_of_measurement:''):'—';
        const members=t.kind==='room'?(Array.isArray(a.entity_id)?a.entity_id:[]):[];
        const rows=t.kind==='room'?members.map(id=>[this._hass.states[id]?.attributes?.friendly_name || id,this.advancedLabel(this._hass.states[id]?.state || 'Non disponibile')]):Object.entries(a).filter(([k,val])=>!['friendly_name','icon','entity_picture','supported_features','device_class','unit_of_measurement'].includes(k)&&['string','number','boolean'].includes(typeof val)).slice(0,8).map(([k,val])=>[k.replaceAll('_',' '),String(val)]);
        t.meta.textContent=t.kind==='room'?members.length+' dispositivi associati':'Dati disponibili del dispositivo';
        const key=JSON.stringify(rows);
        if(t.rowsKey!==key){t.rowsKey=key;t.results.replaceChildren();for(const [label,val] of rows){const row=this.el('div','extra-list-row');row.append(this.el('span','',label),this.el('span','',val));t.results.append(row);}}
      }
    }
  }
  connectedCallback(){
    if(!this._cameraTimer)this._cameraTimer=setInterval(()=>{
      if(!document.hidden && this.isConnected)this.refreshCameras();
    },10000);
  }
  disconnectedCallback(){
    clearInterval(this._cameraTimer);this._cameraTimer=null;
  }
  advancedAvailable(e){return !!e && !['unknown','unavailable'].includes(e.state);}
  advancedNumber(value){return value!==null && value!==undefined && value!=='' && Number.isFinite(Number(value))?Number(value):null;}
  advancedFeature(a,flag){return (Number(a.supported_features || 0)&flag)!==0;}
  lightCaps(a){
    const modes=Array.isArray(a.supported_color_modes)?a.supported_color_modes:[];
    return {brightness:modes.some(x=>['brightness','color_temp','hs','xy','rgb','rgbw','rgbww','white'].includes(x)),
      rgb:modes.some(x=>['hs','xy','rgb','rgbw','rgbww'].includes(x)),kelvin:modes.includes('color_temp')};
  }
  advancedLabel(value){
    return ({off:'Spento',on:'Acceso',heat:'Riscaldamento',cool:'Raffrescamento',heat_cool:'Caldo / freddo',auto:'Automatico',dry:'Deumidificazione',fan_only:'Ventilazione',heating:'Riscaldamento',cooling:'Raffrescamento',drying:'Deumidificazione',fan:'Ventilazione',idle:'In attesa',open:'Aperta',closed:'Chiusa',opening:'In apertura',closing:'In chiusura',streaming:'Streaming',recording:'Registrazione'})[value] || value;
  }
  advancedCommand(t,label,glyph,fn){
    const btn=this.el('button','advanced-command');btn.type='button';
    if(glyph)btn.append(this.icon(glyph));
    const text=this.el('span','',label);btn.append(text);btn.addEventListener('click',fn);
    return {btn,text};
  }
  async advancedSend(t,service,data={}){
    const current=this._hass?.states[t.entry.entity];
    if(t.busy || !this.advancedAvailable(current))return;
    t.busy=true;t.error.textContent='';this.refreshAdvanced();
    try{await this._hass.callService(t.kind,service,{...data,entity_id:t.entry.entity});}
    catch(e){t.error.textContent='Comando non riuscito: '+(e.message || String(e));}
    finally{t.busy=false;this.refreshAdvanced();}
  }
  advancedRange(t,label,service,field,unit,convert=v=>v){
    const wrap=this.el('div','advanced-control'),head=this.el('div','advanced-control-label'),value=this.el('span','', '—');
    head.append(this.el('span','',label),value);
    const input=this.el('input');input.type='range';input.disabled=true;input.setAttribute('aria-label',label);
    const control={wrap,input,value,unit,dragging:false};
    input.addEventListener('pointerdown',()=>{control.dragging=true;});
    for(const ev of ['pointerup','pointercancel','blur'])input.addEventListener(ev,()=>{control.dragging=false;});
    input.addEventListener('input',()=>{value.textContent=input.value+unit;});
    input.addEventListener('change',()=>{control.dragging=false;(['media_player','vacuum'].includes(t.kind)?this.extraSend(t,service,{[field]:convert(Number(input.value))}):this.advancedSend(t,service,{[field]:convert(Number(input.value))}));});
    wrap.append(head,input);t.body.append(wrap);return control;
  }
  updateAdvancedRange(c,enabled,visible,min,max,step,value){
    c.wrap.hidden=!visible;
    c.input.disabled=!enabled||!visible;
    if(!visible)return;
    const valid=Number.isFinite(min)&&Number.isFinite(max)&&max>min&&Number.isFinite(step)&&step>0;
    c.input.disabled=!enabled||!valid;
    if(!valid)return;
    c.input.min=String(min);c.input.max=String(max);c.input.step=String(step);
    if(c.dragging)return;
    c.input.value=String(value===null?min:Math.max(min,Math.min(max,value)));
    c.value.textContent=value===null?'—':new Intl.NumberFormat('it-IT',{maximumFractionDigits:2}).format(value)+c.unit;
  }
  advancedSelect(t,label,service,field){
    const wrap=this.el('label','advanced-control'),input=this.el('select');input.disabled=true;
    input.setAttribute('aria-label',label);
    wrap.append(this.el('span','advanced-control-label',label),input);
    input.addEventListener('change',()=>{if(input.value)(['media_player','vacuum'].includes(t.kind)?this.extraSend(t,service,{[field]:input.value}):this.advancedSend(t,service,{[field]:input.value}));});
    t.body.append(wrap);return {wrap,input,key:null};
  }
  updateAdvancedSelect(c,enabled,options,value){
    options=Array.isArray(options)?options.filter(x=>typeof x==='string'):[];
    c.wrap.hidden=!options.length;c.input.disabled=!enabled||!options.length;
    const key=JSON.stringify(options);
    if(key!==c.key){
      c.key=key;c.input.replaceChildren();
      const empty=this.el('option','','Seleziona');empty.value='';empty.disabled=true;c.input.append(empty);
      for(const option of options){const item=this.el('option','',this.advancedLabel(option));item.value=option;c.input.append(item);}
    }
    c.input.value=options.includes(value)?value:'';
  }
  buildAdvanced(grid,kind,entry){
    const card=this.el('section','advanced-card'),head=this.el('div','advanced-head');
    const symbol=this.el('div','advanced-symbol'),glyph=this.icon(entry.icon || ({climate:'mdi:air-conditioner',cover:'mdi:blinds',light:'mdi:lightbulb-outline',camera:'mdi:cctv'})[kind]);symbol.append(glyph);
    const labels=this.el('div','advanced-labels'),name=this.el('div','advanced-name',this.cardName(entry)),status=this.el('div','advanced-state','—');labels.append(name,status);
    const more=this.el('button','advanced-more');more.type='button';more.setAttribute('aria-label','Dettagli '+this.cardName(entry));more.append(this.icon('mdi:dots-horizontal'));
    const showDetails=()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true}));
    more.addEventListener('click',showDetails);head.append(symbol,labels,more);
    const body=this.el('div','advanced-body'),error=this.el('div','advanced-error');error.setAttribute('role','status');
    card.append(head,body,error);grid.append(card);
    const t={kind,entry,card,body,name,status,error,more,busy:false,glyph};
    this._advancedTiles.push(t);
    if(kind==='climate'){
      const row=this.el('div','advanced-row');t.current=this.el('div','advanced-value','—');t.currentLabel=this.el('span','advanced-hint','Temperatura ambiente');row.append(t.current,t.currentLabel);body.append(row);
      t.mode=this.advancedSelect(t,'Modalità','set_hvac_mode','hvac_mode');
      t.temp=this.advancedRange(t,'Temperatura desiderata','set_temperature','temperature','°');
      t.pair=this.el('div','advanced-pair');
      t.low=this.el('input');t.high=this.el('input');t.low.type=t.high.type='number';
      for(const [input,label] of [[t.low,'Minima'],[t.high,'Massima']]){
        const wrap=this.el('label','advanced-control');wrap.append(this.el('span','advanced-control-label',label),input);t.pair.append(wrap);
      }
      t.rangeApply=this.advancedCommand(t,'Applica intervallo','mdi:check',()=>{
        const low=this.advancedNumber(t.low.value),high=this.advancedNumber(t.high.value);
        if(low===null||high===null||low>high||!t.low.checkValidity()||!t.high.checkValidity()){t.error.textContent='Intervallo di temperatura non valido.';return;}
        this.advancedSend(t,'set_temperature',{target_temp_low:low,target_temp_high:high});
      }).btn;
      body.append(t.pair,t.rangeApply);
      t.fan=this.advancedSelect(t,'Ventola','set_fan_mode','fan_mode');
      t.swing=this.advancedSelect(t,'Oscillazione','set_swing_mode','swing_mode');
      t.preset=this.advancedSelect(t,'Preset','set_preset_mode','preset_mode');
    }else if(kind==='cover'){
      const row=this.el('div','advanced-row');t.current=this.el('div','advanced-value','—');row.append(t.current,this.el('span','advanced-hint','Apertura'));body.append(row);
      const buttons=this.el('div','advanced-buttons');
      t.coverButtons=[['Apri','mdi:arrow-up','open_cover',1],['Stop','mdi:stop','stop_cover',8],['Chiudi','mdi:arrow-down','close_cover',2]].map(([label,icon,service,flag])=>{
        const cmd=this.advancedCommand(t,label,icon,()=>this.advancedSend(t,service));buttons.append(cmd.btn);return {...cmd,flag};
      });body.append(buttons);
      t.position=this.advancedRange(t,'Posizione','set_cover_position','position','%');
      t.tilt=this.advancedRange(t,'Inclinazione','set_cover_tilt_position','tilt_position','%');
    }else if(kind==='light'){
      t.power=this.advancedCommand(t,'Accendi','mdi:power',()=>{
        const e=this._hass.states[entry.entity];
        this.advancedSend(t,e?.state==='on'?'turn_off':'turn_on');
      });body.append(t.power.btn);
      t.brightness=this.advancedRange(t,'Luminosità','turn_on','brightness_pct','%');
      t.colorWrap=this.el('label','advanced-control');t.color=this.el('input');t.color.type='color';t.color.setAttribute('aria-label','Colore RGB');
      t.colorWrap.append(this.el('span','advanced-control-label','Colore RGB'),t.color);
      t.color.addEventListener('change',()=>{
        const rgb=t.color.value.match(/[0-9a-f]{2}/gi)?.map(x=>parseInt(x,16));
        if(rgb?.length===3)this.advancedSend(t,'turn_on',{rgb_color:rgb});
      });body.append(t.colorWrap);
      t.kelvin=this.advancedRange(t,'Temperatura colore','turn_on','color_temp_kelvin',' K');
      t.effect=this.advancedSelect(t,'Effetto','turn_on','effect');
    }else{
      const frame=this.el('div','camera-frame'),placeholder=this.el('div','camera-placeholder');
      placeholder.append(this.icon('mdi:cctv'),this.el('span','','Anteprima non disponibile'));
      const img=this.el('img');img.alt='Anteprima '+this.cardName(entry);img.hidden=true;img.referrerPolicy='no-referrer';
      img.addEventListener('load',()=>{img.hidden=false;placeholder.hidden=true;});
      img.addEventListener('error',()=>{img.hidden=true;placeholder.hidden=false;});
      frame.append(placeholder,img);body.append(frame);
      const footer=this.el('div','camera-footer'),stamp=this.el('span','','Snapshot · ogni 10 s');
      const refresh=this.smallAction('Aggiorna','mdi:refresh',()=>this.updateCamera(t,true));
      const live=this.smallAction('Apri video','mdi:play-circle-outline',showDetails);
      footer.append(stamp,refresh,live);body.append(footer);
      Object.assign(t,{img,placeholder,stamp,refresh,live,lastImage:0,imagePath:''});
    }
  }
  updateCamera(t,force=false){
    const e=this._hass?.states[t.entry.entity],a=e?.attributes || {};
    const path=typeof a.entity_picture==='string'?a.entity_picture:'';
    const available=this.advancedAvailable(e) && e.state!=='off';
    let url=null;
    try{
      const candidate=new URL(path,location.origin);
      if(path.startsWith('/api/camera_proxy/') && candidate.origin===location.origin && candidate.pathname==='/api/camera_proxy/'+t.entry.entity)url=candidate;
    }catch{}
    const streaming=this.cameraSupportsStream(e);t.live.hidden=!streaming;t.more.hidden=!streaming;t.live.disabled=!available||!streaming;t.refresh.disabled=!available||!url;
    t.stamp.textContent=streaming?'Snapshot · ogni 10 s':'Solo immagine · ogni 10 s';
    if(!available||!url){t.img.removeAttribute('src');t.img.hidden=true;t.placeholder.hidden=false;t.imagePath='';return;}
    const now=Date.now();
    if(force||path!==t.imagePath||now-t.lastImage>=10000){
      t.imagePath=path;t.lastImage=now;url.searchParams.set('_hki',String(now));t.img.src=url.pathname+url.search;
    }
  }
  refreshCameras(){for(const t of this._advancedTiles || [])if(t.kind==='camera')this.updateCamera(t);}
  refreshAdvanced(){
    const fmt=new Intl.NumberFormat('it-IT',{maximumFractionDigits:2});
    const number=v=>this.advancedNumber(v);
    for(const t of this._advancedTiles || []){
      const e=this._hass.states[t.entry.entity],a=e?.attributes || {},available=this.advancedAvailable(e),enabled=available&&!t.busy;
      t.name.textContent=this.cardName(t.entry);t.more.disabled=!e;
      t.status.textContent=available?this.advancedLabel(e.state):'Non disponibile';
      t.card.dataset.active=String(available&&!['off','closed','idle'].includes(e.state));
      if(t.kind==='climate'){
        const current=number(a.current_temperature),temp=number(a.temperature),min=number(a.min_temp),max=number(a.max_temp),step=number(a.target_temp_step)||0.5;
        const unit=a.temperature_unit || (this._hass.config?.unit_system?.temperature || '°C');
        t.current.textContent=current===null?'—':fmt.format(current)+' '+unit;
        if(available && a.hvac_action)t.status.textContent=this.advancedLabel(e.state)+' · '+this.advancedLabel(a.hvac_action);
        this.updateAdvancedSelect(t.mode,enabled,a.hvac_modes,e?.state);
        const rangeMode=e?.state==='heat_cool'||(this.advancedFeature(a,2)&&!this.advancedFeature(a,1));
        const single=this.advancedFeature(a,1)&&!rangeMode;
        t.temp.unit=' '+unit;
        this.updateAdvancedRange(t.temp,enabled,single,min,max,step,temp);
        const ranged=this.advancedFeature(a,2)&&rangeMode;
        t.pair.hidden=t.rangeApply.hidden=!ranged;
        const valid=min!==null&&max!==null&&max>min;
        const pairKey=JSON.stringify([a.target_temp_low,a.target_temp_high,min,max,step]);
        for(const [input,val] of [[t.low,number(a.target_temp_low)],[t.high,number(a.target_temp_high)]]){
          input.disabled=!enabled||!ranged||!valid;
          input.min=String(min??'');input.max=String(max??'');input.step=String(step);
          if(t.pairKey!==pairKey && this.shadowRoot.activeElement!==input)input.value=val===null?'':String(val);
        }
        t.pairKey=pairKey;t.rangeApply.disabled=!enabled||!ranged||!valid;
        this.updateAdvancedSelect(t.fan,enabled,this.advancedFeature(a,8)?a.fan_modes:[],a.fan_mode);
        this.updateAdvancedSelect(t.swing,enabled,this.advancedFeature(a,32)?a.swing_modes:[],a.swing_mode);
        this.updateAdvancedSelect(t.preset,enabled,this.advancedFeature(a,16)?a.preset_modes:[],a.preset_mode);
      }else if(t.kind==='cover'){
        const pos=number(a.current_position);
        t.current.textContent=pos===null?'—':fmt.format(pos)+'%';
        for(const cmd of t.coverButtons){const supported=this.advancedFeature(a,cmd.flag);cmd.btn.hidden=!supported;cmd.btn.disabled=!enabled||!supported;}
        this.updateAdvancedRange(t.position,enabled,this.advancedFeature(a,4),0,100,1,pos);
        this.updateAdvancedRange(t.tilt,enabled,this.advancedFeature(a,128),0,100,1,number(a.current_tilt_position));
      }else if(t.kind==='light'){
        const cap=this.lightCaps(a),on=e?.state==='on';
        t.power.btn.disabled=!enabled;t.power.btn.setAttribute('aria-pressed',String(on));t.power.text.textContent=on?'Spegni':'Accendi';
        const brightness=number(a.brightness);
        this.updateAdvancedRange(t.brightness,enabled,cap.brightness,0,100,1,brightness===null?(on?null:0):Math.round(brightness*100/255));
        t.colorWrap.hidden=!cap.rgb;t.color.disabled=!enabled||!cap.rgb;
        if(Array.isArray(a.rgb_color)&&a.rgb_color.length===3&&a.rgb_color.every(x=>Number.isFinite(x)) && this.shadowRoot.activeElement!==t.color){
          t.color.value='#'+a.rgb_color.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
        }
        const min=number(a.min_color_temp_kelvin),max=number(a.max_color_temp_kelvin);
        this.updateAdvancedRange(t.kelvin,enabled,cap.kelvin&&min!==null&&max!==null,min,max,1,number(a.color_temp_kelvin));
        this.updateAdvancedSelect(t.effect,enabled,a.effect_list,a.effect);
      }else if(t.kind==='camera')this.updateCamera(t);
    }
  }
  buildSpecial(grid,kind,entry){
    if(kind==='slider'){
      const card=this.el('div','range-card'),title=this.el('div','range-title');
      title.append(this.icon(entry.icon || 'mdi:tune-variant'),this.el('span','',this.cardName(entry)));
      const value=this.el('div','range-value','—'),range=this.el('input');
      range.type='range';range.disabled=true;range.setAttribute('aria-label',this.cardName(entry));
      range.addEventListener('input',()=>{value.textContent=range.value+' '+(this._hass.states[entry.entity]?.attributes?.unit_of_measurement || '');});
      range.addEventListener('change',async ()=>{
        if(range.disabled || range.dataset.busy==='true')return;
        range.disabled=true;range.dataset.busy='true';
        try{await this._hass.callService('input_number','set_value',{entity_id:entry.entity,value:Number(range.value)});}
        catch(e){this.error.textContent=e.message || String(e);}
        finally{range.dataset.busy='false';this.refreshSpecial();}
      });
      card.append(title,value,range);grid.append(card);this._specialTiles.push({kind,entry,range,value});
    }else{
      const card=this.el('button','presence-card');card.type='button';
      const avatar=this.el('div','presence-avatar'),name=this.el('div','presence-name',this.cardName(entry)),value=this.el('div','presence-state','—');
      const labels=this.el('div');labels.append(name,value);card.append(avatar,labels);
      card.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true})));
      grid.append(card);this._specialTiles.push({kind,entry,card,avatar,name,value,picture:null});
    }
  }
  refreshSpecial(){
    const fmt=new Intl.NumberFormat('it-IT',{maximumFractionDigits:2});
    for(const t of this._specialTiles || []){
      const e=this._hass.states[t.entry.entity],a=e?.attributes || {};
      if(t.kind==='slider'){
        const n=Number(e?.state),min=Number(a.min),max=Number(a.max),step=Number(a.step);
        const ok=Number.isFinite(n)&&Number.isFinite(min)&&Number.isFinite(max)&&max>min&&Number.isFinite(step)&&step>0;
        t.range.disabled=!ok||t.range.dataset.busy==='true';
        if(!ok){t.value.textContent='—';continue;}
        t.range.min=String(min);t.range.max=String(max);t.range.step=String(step);
        if(this.shadowRoot.activeElement!==t.range){t.range.value=String(n);t.value.textContent=fmt.format(n)+(a.unit_of_measurement?' '+a.unit_of_measurement:'');}
      }else{
        t.card.disabled=!e;
        t.name.textContent=t.entry.name || a.friendly_name || t.entry.entity;
        t.card.dataset.home=String(e?.state==='home');
        t.value.textContent=e?.state==='home'?'In casa':e?.state==='not_home'?'Fuori casa':!e||['unknown','unavailable'].includes(e.state)?'Non disponibile':e.state;
        const picture=typeof a.entity_picture==='string' && a.entity_picture.startsWith('/') && !a.entity_picture.startsWith('//') && !a.entity_picture.includes('\\')?a.entity_picture:'';
        if(t.picture!==picture){
          t.picture=picture;t.avatar.replaceChildren();
          if(picture){const img=this.el('img');img.alt='';img.src=picture;img.addEventListener('error',()=>t.avatar.replaceChildren(this.icon('mdi:account')),{once:true});t.avatar.append(img);}
          else t.avatar.append(this.icon('mdi:account'));
        }
      }
    }
  }
  buildTiles(grid,entities){
    for (const entity of entities) {
      if (!entity.entity) continue;
      const tile=this.el('div','tile');
      const accents={light:'var(--state-light-active-color,var(--hki-accent))',comfort:'var(--state-climate-heat-color,var(--hki-accent))',security:'var(--hki-success)',opening:'var(--warning-color,var(--hki-accent))'};
      if(accents[entity.tone]) tile.style.setProperty('--tile-accent',accents[entity.tone]);
      const toggle=this.el('button','toggle');
      toggle.type='button';
      const glyph=this.icon(entity.icon || (entity.entity.startsWith('switch.')?'mdi:power-plug':'mdi:lightbulb'));
      const labels=this.el('div','labels');
      const name=this.el('span','name');
      const state=this.el('span','state');
      labels.append(name,state);
      toggle.append(glyph,labels);
      toggle.addEventListener('click',async ()=>{
        if (!this._hass || toggle.disabled || toggle.dataset.busy==='true') return;
        this.error.textContent='';
        toggle.dataset.busy='true';
        toggle.setAttribute('aria-busy','true');
        try {
          await this._hass.callService('homeassistant','toggle',{entity_id:entity.entity});
        } catch(e) { this.error.textContent='Comando non riuscito: '+(e.message || e); }
        finally{toggle.dataset.busy='false';toggle.removeAttribute('aria-busy');}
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
  }
  refreshInfo(){
    const weatherLabels={'sunny':'Sole','clear-night':'Sereno','partlycloudy':'Parzialmente nuvoloso','cloudy':'Nuvoloso','rainy':'Pioggia','pouring':'Pioggia intensa','snowy':'Neve','fog':'Nebbia','windy':'Ventoso','lightning':'Temporale','hail':'Grandine'};
    const weatherIcons={sunny:'mdi:weather-sunny','clear-night':'mdi:weather-night',partlycloudy:'mdi:weather-partly-cloudy',cloudy:'mdi:weather-cloudy',rainy:'mdi:weather-rainy',pouring:'mdi:weather-pouring',snowy:'mdi:weather-snowy',fog:'mdi:weather-fog',windy:'mdi:weather-windy',lightning:'mdi:weather-lightning',hail:'mdi:weather-hail'};
    const numberFormat=new Intl.NumberFormat('it-IT',{maximumFractionDigits:1});
    for(const {entry,tile,value,sub,glyph,label} of this._infoTiles || []){
      if(label)label.textContent=this.cardName(entry);
      const entity=this._hass.states[entry.entity];
      const available=!!entity && !['unknown','unavailable'].includes(entity.state);
      tile.disabled=!entity;
      if(!available){value.textContent='—';sub.textContent='Non disponibile';continue;}
      if(entry.entity.startsWith('weather.')){
        const t=entity.attributes.temperature;
        value.textContent=t!==undefined && t!==null && Number.isFinite(Number(t))?numberFormat.format(Number(t))+' '+(entity.attributes.temperature_unit || '°C'):'—';
        glyph.setAttribute('icon',weatherIcons[entity.state] || entry.icon || 'mdi:weather-cloudy');
        sub.textContent=weatherLabels[entity.state] || entity.state;
      }else{
        const unit=entity.attributes.unit_of_measurement || entry.unit || '';
        value.textContent=(unit && Number.isFinite(Number(entity.state))?numberFormat.format(Number(entity.state)):entity.state)+(unit?' '+unit:'');
        sub.textContent=entry.description || '';
      }
    }
  }
  resolvePageKey(){
    const base=this.config.layout_key || (this.config.title==='greeting'?'home':'menu');
    const page=new URLSearchParams(location.search).get('hki_page');
    return base==='menu' && /^page_[a-f0-9]{12}$/.test(page || '')?page:base;
  }
  layoutKey(){return this._pageKey || this.config.layout_key || (this.config.title==='greeting'?'home':'menu');}
  pageName(){
    const key=this.layoutKey();
    return this._pages?.find(p=>p.id===key)?.name || ({home:'Home',menu:'Menu',demo:'Demo'})[key] || 'Pagina';
  }
  pagePath(id){return this.withChrome(this.dashboardPath('menu')+'?hki_page='+encodeURIComponent(id));}
  groupPages(pages){
    const groups=new Map();for(const page of pages || []){const floor=String(page.floor || '').trim();if(!groups.has(floor))groups.set(floor,[]);groups.get(floor).push(page);}
    return [...groups.entries()].sort(([a],[b])=>a===b?0:!a?1:!b?-1:a.localeCompare(b,'it',{numeric:true}));
  }
  renderPageLinks(){
    if(!this._pageLinks)return;
    const pages=this._pages || [];this._pageLinks.replaceChildren();this._pageLinks.hidden=!pages.length;this._roomLinks=[];
    this._pageLinks.classList.toggle('room-overview',this.layoutKey()==='menu');
    if(this.layoutKey()==='menu')this._pageLinks.classList.remove('page-links');else this._pageLinks.classList.add('page-links');
    const grouped=this.layoutKey()==='menu'&&pages.some(p=>p.floor);
    for(const [floor,items] of (grouped?this.groupPages(pages):[['',pages]])){
      const group=grouped?this.el('section','room-floor'):this._pageLinks;
      if(grouped){group.append(this.el('h2','',floor || 'Altre stanze'));this._pageLinks.append(group);}
      for(const page of items){
      const a=this.el('a');a.href=this.pagePath(page.id);
      if(page.id===this.layoutKey())a.setAttribute('aria-current','page');
      if(this.layoutKey()==='menu'){
        const labels=this.el('div','advanced-labels'),status=this.el('span','advanced-state');
        labels.append(this.el('strong','advanced-name',page.name),status);
        a.append(this.icon(page.icon || 'mdi:view-dashboard-outline'),labels,this.icon('mdi:chevron-right'));
        this._roomLinks.push({page,status});
      }else a.append(this.icon(page.icon || 'mdi:view-dashboard-outline'),this.el('span','',page.name));
      group.append(a);
      }
    }
  }
  roomStatus(ids,states){
    let lights=0,open=0,offline=0,total=0;
    for(const id of new Set(ids || [])){
      const e=states?.[id];if(!e)continue;total++;
      if(e.state==='unavailable')offline++;
      if(id.startsWith('light.')&&e.state==='on')lights++;
      if(id.startsWith('cover.')&&['open','opening'].includes(e.state))open++;
      if(id.startsWith('binary_sensor.')&&['door','window','opening','garage_door'].includes(e.attributes?.device_class)&&e.state==='on')open++;
    }
    return {total,lights,open,offline};
  }
  refreshRoomLinks(){
    for(const {page,status} of this._roomLinks || []){
      const ids=this._roomEntities?.[page.id] || [],v=this.roomStatus(ids,this._hass?.states),parts=[];
      if(v.lights)parts.push(v.lights+' luci accese');
      if(v.open)parts.push(v.open+' aperture');
      if(v.offline)parts.push(v.offline+' non disponibili');
      status.textContent=parts.join(' · ') || (v.total?v.total+' entità':'Apri pagina');
      status.classList.toggle('room-alert',v.offline>0);
    }
  }
  healthAlerts(states,threshold=20){
    const alerts=[];
    for(const [id,e] of Object.entries(states || {})){
      const a=e.attributes || {},domain=id.split('.')[0];
      if(!['light','switch','cover','climate','camera','media_player','vacuum','alarm_control_panel','lock','sensor','binary_sensor','fan','humidifier','water_heater','device_tracker'].includes(domain))continue;
      const name=a.friendly_name || id;
      if(domain==='alarm_control_panel'&&e.state==='triggered'){
        alerts.push({id,name,kind:'alarm',detail:'Allarme scattato',icon:'mdi:shield-alert-outline'});continue;
      }
      if(e.state==='unavailable'){
        alerts.push({id,name,kind:'offline',detail:'Entità non disponibile',icon:'mdi:lan-disconnect'});continue;
      }
      if(e.state==='unknown')continue;
      if(domain==='binary_sensor'&&a.device_class==='battery'&&e.state==='on'){
        alerts.push({id,name,kind:'battery',detail:'Batteria scarica',icon:'mdi:battery-alert-variant-outline'});continue;
      }
      const raw=a.device_class==='battery'&&domain==='sensor'&&a.unit_of_measurement==='%'?e.state:a.battery_level;
      if(raw===undefined||raw===null||typeof raw==='boolean'||String(raw).trim()==='')continue;
      const level=Number(raw);
      if(Number.isFinite(level)&&level>=0&&level<=threshold)alerts.push({id,name,kind:'battery',detail:'Batteria '+level.toLocaleString('it-IT')+'%',icon:'mdi:battery-alert-variant-outline',level});
    }
    const priority={alarm:0,offline:1,battery:2};
    return alerts.sort((a,b)=>priority[a.kind]-priority[b.kind]||(a.kind==='battery'?(a.level??100)-(b.level??100):0)||a.name.localeCompare(b.name,'it'));
  }
  refreshHealth(){
    if(!this._healthBtn||!this._hass)return;
    const p=this.preferences();
    if(this._healthStates!==this._hass.states||this._healthThreshold!==p.batteryThreshold){
      this._healthStates=this._hass.states;this._healthThreshold=p.batteryThreshold;
      this._healthAlerts=this.healthAlerts(this._hass.states,p.batteryThreshold);
    }
    const alerts=this._healthAlerts || [],count=alerts.length;
    this._healthBadge.hidden=!count;this._healthBadge.textContent=count>99?'99+':String(count);
    this._healthBtn.classList.toggle('has-count',count>0);
    this._healthBtn.title='Stato della casa: '+count+' segnalazioni';
    this._healthBtn.setAttribute('aria-label',this._healthBtn.title);
    if(this._healthDialog?.open)this._renderHealth?.();
  }
  openHealthCenter(){
    if(!this._hass||this._healthDialog?.open)return;
    this.closeHeaderPanel();this.refreshHealth();
    const dlg=this.dialog('layout-editor','Stato della casa');this._healthDialog=dlg;
    const summary=this.el('div','health-summary'),filter=this.selectOptions([['all','Tutte le segnalazioni'],['alarm','Allarmi'],['offline','Entità offline'],['battery','Batterie scariche']],'all');
    filter.setAttribute('aria-label','Filtra segnalazioni');
    const list=this.el('div','health-list'),note=this.el('p','extra-note');let snapshot='';
    const render=()=>{
      const alerts=this._healthAlerts || [],key=JSON.stringify([alerts,filter.value,this._healthThreshold]);if(key===snapshot)return;snapshot=key;
      summary.replaceChildren();
      for(const [kind,label] of [['alarm','Allarmi'],['offline','Offline'],['battery','Batterie']]){
        const item=this.el('div','health-stat');item.append(this.el('strong','',String(alerts.filter(a=>a.kind===kind).length)),this.el('span','',label));summary.append(item);
      }
      note.textContent='Soglia batteria: '+this._healthThreshold+'%. Segnalazioni ricavate dagli stati attuali, non dallo storico.';
      list.replaceChildren();const visible=alerts.filter(a=>filter.value==='all'||a.kind===filter.value);
      for(const a of visible.slice(0,150)){
        const row=this.el('button','health-item');row.type='button';row.dataset.kind=a.kind;
        const labels=this.el('div','advanced-labels');labels.append(this.el('strong','advanced-name',a.name),this.el('span','advanced-state',a.id+' · '+a.detail));
        row.append(this.icon(a.icon),labels,this.icon('mdi:chevron-right'));
        row.addEventListener('click',()=>{dlg.close();this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:a.id},bubbles:true,composed:true}));});
        list.append(row);
      }
      if(!visible.length)list.append(this.el('div','health-empty','Nessuna segnalazione rilevata in questa categoria.'));
      if(visible.length>150)list.append(this.el('p','extra-note','Mostrate le prime 150 segnalazioni.'));
    };
    this._renderHealth=render;filter.addEventListener('change',render);
    dlg.addEventListener('close',()=>{this._renderHealth=null;this._healthDialog=null;},{once:true});
    dlg.append(summary,filter,note,list);render();dlg.showModal();
  }
  settingsLink(label,icon,action){
    const button=this.el('button','profile-item');button.type='button';
    button.append(this.icon(icon),this.el('span','',label),this.icon('mdi:chevron-right'));
    button.addEventListener('click',action);return button;
  }
  async toggleFullscreen(){
    this.closeHeaderPanel();
    try{if(this.matches(':fullscreen'))await document.exitFullscreen();else if(this.requestFullscreen&&document.fullscreenEnabled)await this.requestFullscreen();else throw Error('Schermo intero non supportato');}
    catch(e){this.error.textContent=e.message || String(e);}
  }
  openSettingsCenter(){
    if(!this._hass||this._settingsDialog?.open)return;
    this.closeHeaderPanel();const admin=!!this._hass.user?.is_admin;
    const dlg=this.dialog('layout-editor','Impostazioni HKI');this._settingsDialog=dlg;
    const grid=this.el('div','settings-grid');
    const groups=[
      ['Personale','mdi:account-outline',[
        ['Layout personale','mdi:view-dashboard-edit-outline',()=>this.openLayoutEditor(true),false],['Preferiti','mdi:star-outline',()=>this.openFavorites(),false]]],
      ['Dashboard','mdi:view-dashboard-outline',[
        ['Dashboard condivisa','mdi:view-dashboard-edit-outline',()=>this.openLayoutEditor(),true],
        ['Gestisci pagine','mdi:tab-plus',()=>this.openPageManager(),true],
        ['Indicatori superiori','mdi:counter',()=>this.openHeaderSettings(),true]]],
      ['Casa','mdi:home-outline',[
        ['Configura la casa','mdi:auto-fix',()=>this.openFirstSetup(),true],
        ['Cerca dispositivi','mdi:magnify',()=>this.openDeviceSearch(),false]]],
      ['Automazioni','mdi:calendar-clock',[
        ['Scheduler avanzato','mdi:calendar-clock',()=>this.openAdvancedScheduler(),true],
        ['Scheduler precedente (demo)','mdi:calendar-outline',()=>this.openScheduler(),true]]],
      ['Aspetto e dispositivo','mdi:palette-outline',[
        ['Aspetto e navigazione','mdi:monitor-cellphone',()=>this.openPreferences(),false],
        ['Temi HKI','mdi:palette-outline',()=>this.openThemes(),false],
        ['Personalizza header','mdi:format-list-bulleted',()=>this.openHeaderPresentation(),false],
        ['Barre Home Assistant','mdi:monitor-dashboard',()=>this.openChromeSettings(),false],
        [this.matches(':fullscreen')?'Esci da schermo intero':'Schermo intero','mdi:fullscreen',()=>this.toggleFullscreen(),false]]],
      ['Energia','mdi:flash-outline',[
        ['Riepilogo energetico','mdi:chart-line',()=>this.openEnergyCenter(),false]]],
      ['Segnalazioni','mdi:bell-outline',[
        ['Stato della casa','mdi:home-heart',()=>this.openHealthCenter(),false]]],
      ['Sistema','mdi:cog-outline',[
        ['Card e dipendenze','mdi:puzzle-outline',()=>this.openDependencies(),false],
        ['Backup e ripristino','mdi:backup-restore',()=>this.openBackup(),true]]]
    ];
    for(const [name,icon,items] of groups){
      const visible=items.filter(x=>!x[3]||admin);if(!visible.length)continue;
      const group=this.el('section','settings-group'),head=this.el('div','settings-group-title');head.append(this.icon(icon),this.el('span','',name));group.append(head);
      for(const [label,glyph,action] of visible)group.append(this.settingsLink(label,glyph,()=>{dlg.close();action();}));
      grid.append(group);
    }
    dlg.append(this.el('p','hero-sub','Gestisci HKI da un unico pannello. I colori e il tema seguono Home Assistant.'),grid);
    dlg.addEventListener('close',()=>{if(this._settingsDialog===dlg)this._settingsDialog=null;},{once:true});dlg.showModal();
  }
  async openFavorites(){
    if(!this._hass||this._favoritesDialog?.open)return;this.closeHeaderPanel();await this.loadLayout(true);
    if(this._favoritesDialog?.open)return;
    const dlg=this.dialog('layout-subeditor','Preferiti personali');this._favoritesDialog=dlg;
    const list=this.el('div','layout-list'),error=this.el('div','editor-error');
    let draft=[...(this._favorites || [])];const ids=Object.keys(this._hass.states).filter(id=>/^(light|switch|cover|climate|camera|media_player|vacuum|sensor|binary_sensor|fan|lock|scene|script)\./.test(id)).sort((a,b)=>this.cardName(a).localeCompare(this.cardName(b),'it'));
    const select=this.selectOptions([['','Aggiungi dispositivo'],...ids.map(id=>[id,this.cardName(id)+' · '+id])],'');
    select.setAttribute('aria-label','Aggiungi dispositivo ai preferiti');
    const save=this.smallAction('Salva preferiti','mdi:check',async()=>{
      save.disabled=true;try{const result=await this._hass.callWS({type:'hki_lab/personal/manage',operation:'favorites',favorites:draft});this._favorites=result.favorites;dlg.close();}catch(e){error.textContent=e.message || String(e);save.disabled=false;}
    });
    const render=()=>{
      list.replaceChildren();
      for(const [index,id] of draft.entries()){
        const row=this.el('div','page-manager-row'),label=this.el('button','profile-item');label.type='button';label.append(this.icon('mdi:star-outline'),this.el('span','',this.cardName(id)));label.disabled=!this._hass.states[id];label.addEventListener('click',()=>{dlg.close();this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:id},bubbles:true,composed:true}));});
        const up=this.mini('Sposta su','mdi:chevron-up',()=>{[draft[index-1],draft[index]]=[draft[index],draft[index-1]];render();});up.disabled=index===0;
        const down=this.mini('Sposta giù','mdi:chevron-down',()=>{[draft[index+1],draft[index]]=[draft[index],draft[index+1]];render();});down.disabled=index===draft.length-1;
        row.append(label,up,down,this.mini('Rimuovi preferito','mdi:close',()=>{draft.splice(index,1);render();}));list.append(row);
      }
      if(!draft.length)list.append(this.el('p','empty-note','Non hai ancora preferiti.'));
    };
    const add=this.smallAction('Aggiungi','mdi:plus',()=>{if(select.value&&!draft.includes(select.value)&&draft.length<40){draft.push(select.value);select.value='';render();}});
    const picker=this.smallAction('Cerca e scegli preferiti','mdi:magnify',()=>this.openEntityPicker({title:'Scegli preferiti',ids,selected:draft,multiple:true,limit:40,apply:values=>{draft=values;render();}}));
    dlg.append(picker,this.el('p','hero-sub','I tuoi preferiti si sincronizzano tra dispositivi con lo stesso account. Seleziona un preferito per aprire i dettagli Home Assistant; salva prima eventuali modifiche.'),select,add,list,error,save);
    dlg.addEventListener('close',()=>{if(this._favoritesDialog===dlg)this._favoritesDialog=null;},{once:true});render();dlg.showModal();
  }
  energyNumber(state,kind){
    if(!state||['unknown','unavailable',''].includes(state.state)||state.state===null||state.state===undefined)return null;
    const value=Number(state.state),unit=state.attributes?.unit_of_measurement;
    if(!Number.isFinite(value))return null;
    if(kind==='power')return unit==='W'?value:unit==='kW'?value*1000:null;
    if(kind==='energy')return value<0?null:unit==='kWh'?value:unit==='Wh'?value/1000:unit==='MWh'?value*1000:null;
    return null;
  }
  normalizeEnergy(raw){
    const p=raw&&typeof raw==='object'?raw:{},id=v=>typeof v==='string'&&/^sensor\.[a-z0-9_]+$/.test(v)?v:'';
    const rate=typeof p.rate==='number'&&Number.isFinite(p.rate)&&p.rate>=0&&p.rate<=100?p.rate:null;
    return {power:id(p.power),daily:id(p.daily),monthly:id(p.monthly),rate};
  }
  energyPreferences(){
    const key='hki-energy-v1:'+(this._hass?.user?.id || 'anonymous');
    try{const saved=localStorage.getItem(key);if(saved)return this.normalizeEnergy(JSON.parse(saved));}catch{}
    // Demo defaults only when the isolated lab exposes its simulated sensors.
    const states=this._hass?.states || {};
    return this.normalizeEnergy({power:states['sensor.hki_lab_power']?'sensor.hki_lab_power':'',daily:states['sensor.hki_lab_energy_daily']?'sensor.hki_lab_energy_daily':'',monthly:states['sensor.hki_lab_energy_monthly']?'sensor.hki_lab_energy_monthly':'',rate:null});
  }
  energySummary(p,states){
    const power=this.energyNumber(states[p.power],'power'),daily=this.energyNumber(states[p.daily],'energy'),monthly=this.energyNumber(states[p.monthly],'energy');
    return {power,daily,monthly,dailyCost:daily!==null&&p.rate!==null?daily*p.rate:null,monthlyCost:monthly!==null&&p.rate!==null?monthly*p.rate:null};
  }
  openEnergySettings(changed){
    const dlg=this.dialog('layout-subeditor','Configura energia'),form=this.el('form'),p=this.energyPreferences();
    const states=this._hass.states,options=(kind,old)=>{
      const units=kind==='power'?['W','kW']:['Wh','kWh','MWh'];
      const ids=Object.keys(states).filter(id=>id.startsWith('sensor.')&&units.includes(states[id].attributes?.unit_of_measurement)).sort((a,b)=>this.cardName(a).localeCompare(this.cardName(b),'it'));
      if(old&&!ids.includes(old))ids.unshift(old);
      return this.selectOptions([['','Non configurato'],...ids.map(id=>[id,this.cardName(id)+' · '+id])],old);
    };
    const power=options('power',p.power),daily=options('energy',p.daily),monthly=options('energy',p.monthly);
    this.field(form,'Potenza istantanea (W / kW)',power);this.field(form,'Consumo da inizio giornata',daily);this.field(form,'Consumo da inizio mese',monthly);
    const rate=this.el('input');rate.type='number';rate.min='0';rate.max='100';rate.step='0.001';rate.placeholder='Non impostata';rate.value=p.rate===null?'':String(p.rate);this.field(form,'Tariffa variabile EUR/kWh',rate);
    const error=this.el('div','editor-error'),save=this.el('button','save','Salva');save.type='submit';form.append(error,save);
    form.addEventListener('submit',e=>{e.preventDefault();try{
      if(daily.value&&daily.value===monthly.value)throw Error('Seleziona contatori distinti per giorno e mese.');
      const next=this.normalizeEnergy({power:power.value,daily:daily.value,monthly:monthly.value,rate:rate.value===''?null:Number(rate.value)});
      localStorage.setItem('hki-energy-v1:'+(this._hass.user?.id || 'anonymous'),JSON.stringify(next));dlg.close();changed();
    }catch(err){error.textContent=err.message || String(err);}});
    dlg.append(this.el('p','hero-sub','Usa contatori che si azzerano rispettivamente ogni giorno e ogni mese (ad es. Utility Meter), non il contatore cumulativo. Le spese sono stime della sola componente variabile. Le impostazioni sono locali a questo utente e browser.'),form);dlg.showModal();
  }
  openEnergyCenter(){
    if(!this._hass||this._energyDialog?.open)return;
    this.closeHeaderPanel();const dlg=this.dialog('layout-editor','Energia');this._energyDialog=dlg;
    const overview=this.el('div','energy-overview'),chart=this.el('div','energy-history'),note=this.el('p','extra-note'),toolbar=this.el('div','energy-toolbar');
    const format=(v,d=2)=>v===null?'—':v.toLocaleString('it-IT',{maximumFractionDigits:d});
    let snapshot='',epoch=0;
    const render=()=>{
      const p=this.energyPreferences(),m=this.energySummary(p,this._hass.states),key=JSON.stringify([p,m]);if(key===snapshot)return;snapshot=key;
      overview.replaceChildren();const rows=[['Potenza attuale',m.power===null?'—':format(m.power,0)+' W','mdi:flash-outline'],['Oggi',m.daily===null?'—':format(m.daily)+' kWh','mdi:calendar-today'],['Questo mese',m.monthly===null?'—':format(m.monthly)+' kWh','mdi:calendar-month'],['Costo mensile stimato',m.monthlyCost===null?'—':m.monthlyCost.toLocaleString('it-IT',{style:'currency',currency:'EUR'}),'mdi:currency-eur']];
      for(const [name,value,icon] of rows){const card=this.el('div','energy-stat');card.append(this.icon(icon),this.el('strong','',value),this.el('span','',name));overview.append(card);}
      note.textContent=(p.rate===null?'Tariffa non configurata.':('Tariffa: '+format(p.rate,3)+' €/kWh · costo di oggi: '+(m.dailyCost===null?'—':m.dailyCost.toLocaleString('it-IT',{style:'currency',currency:'EUR'}))+'.'))+' I costi non includono quote fisse o altre voci non comprese nella tariffa.';
    };
    const load=async()=>{
      const current=++epoch,p=this.energyPreferences();
      chart.replaceChildren(this.el('p','extra-note',p.power?'Caricamento storico potenza…':'Configura un sensore di potenza per vedere lo storico.'));
      if(!p.power)return;
      try{
        const end=new Date(),start=new Date(end.getTime()-86400000);
        const data=await this._hass.callApi('GET','history/period/'+encodeURIComponent(start.toISOString())+'?filter_entity_id='+encodeURIComponent(p.power)+'&end_time='+encodeURIComponent(end.toISOString()));
        if(current!==epoch||!dlg.open)return;
        // Only accept samples with a known power unit; never convert energy as power.
        const raw=Array.isArray(data?.[0])?data[0]:[],fallback=this._hass.states[p.power]?.attributes?.unit_of_measurement;
        const points=this.historyPoints(raw.map(x=>{const value=this.energyNumber({...x,attributes:{unit_of_measurement:x.attributes?.unit_of_measurement||fallback}},'power');return {...x,state:value};})).filter(x=>x.time<=end.getTime());
        chart.replaceChildren();if(!points.length){chart.append(this.el('p','extra-note','Nessuno storico di potenza disponibile.'));return;}
        let min=Infinity,max=-Infinity;for(const x of points){min=Math.min(min,x.value);max=Math.max(max,x.value);}const span=max-min||1;
        const sample=points.filter((_,i)=>i===0||i===points.length-1||i%Math.max(1,Math.ceil(points.length/600))===0);
        const xy=sample.map(x=>[Math.max(8,Math.min(312,8+(x.time-start.getTime())/86400000*304)),91-(x.value-min)/span*76]);
        const svg=this.extraSvg('svg',{viewBox:'0 0 320 105',class:'extra-chart',role:'img','aria-label':'Potenza nelle ultime 24 ore in watt'});
        if(xy.length===1)svg.append(this.extraSvg('circle',{cx:xy[0][0],cy:xy[0][1],r:3,fill:'currentColor'}));else svg.append(this.extraSvg('polyline',{points:xy.map(x=>x.join(',')).join(' '),fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}));
        chart.append(this.el('strong','','Potenza · ultime 24 ore'),svg,this.el('p','extra-note','Min '+format(min,0)+' W · Max '+format(max,0)+' W'));
      }catch(e){if(current===epoch&&dlg.open)chart.replaceChildren(this.el('p','extra-note','Storico non disponibile: '+(e.message || String(e))));}
    };
    toolbar.append(this.smallAction('Configura','mdi:cog-outline',()=>this.openEnergySettings(()=>{render();load();})),this.smallAction('Aggiorna storico','mdi:refresh',load));
    this._renderEnergy=render;dlg.append(toolbar,overview,note,chart);dlg.addEventListener('close',()=>{epoch++;if(this._energyDialog===dlg){this._energyDialog=null;this._renderEnergy=null;}},{once:true});
    dlg.showModal();render();load();
  }
  normalizeHeaderPresentation(raw,keys){
    const p=raw&&typeof raw==='object'?raw:{},allowed=new Set(keys.filter(k=>k!=='profile')),valid=k=>typeof k==='string'&&allowed.has(k);
    const order=[...new Set([...(Array.isArray(p.order)?p.order.filter(valid):[]),...allowed])];
    const hidden=[...new Set(Array.isArray(p.hidden)?p.hidden.filter(valid):[])];
    const icons=Object.fromEntries(Object.entries(p.icons&&typeof p.icons==='object'?p.icons:{}).filter(([k,v])=>valid(k)&&typeof v==='string'&&/^mdi:[a-z0-9-]{1,76}$/.test(v)));
    return {order,hidden,icons,size:p.size==='large'?'large':'normal'};
  }
  headerPresentation(){
    try{return this.normalizeHeaderPresentation(JSON.parse(localStorage.getItem('hki-header-v1:'+(this._hass?.user?.id||'anonymous'))||'{}'),this._headerDefaultOrder||[]);}
    catch{return this.normalizeHeaderPresentation({},this._headerDefaultOrder||[]);}
  }
  applyHeaderPresentation(){
    if(!this._headerActions)return;
    const p=this.headerPresentation(),buttons=new Map(Array.from(this._headerActions.children,b=>[b.dataset.headerKey,b]));
    this.dataset.headerSize=p.size;
    for(const key of p.order){
      const button=buttons.get(key);if(!button)continue;
      const badge=(this._headerBadges||[]).find(x=>x.btn===button);
      button.hidden=p.hidden.includes(key)||!!(badge&&this._headerSettings?.[badge.entry.name]?.hidden);
      if(badge?.entry.kind!=='security')button.querySelector('ha-icon')?.setAttribute('icon',p.icons[key]||button.dataset.defaultIcon);
    }
    const order=[...p.order,'profile'];
    if(order.join('|')!==Array.from(this._headerActions.children,b=>b.dataset.headerKey).join('|'))for(const key of order){const button=buttons.get(key);if(button)this._headerActions.append(button);}
  }
  openHeaderPresentation(){
    this.closeHeaderPanel();const dlg=this.dialog('layout-subeditor','Personalizza header'),p=this.headerPresentation(),buttons=new Map(Array.from(this._headerActions.children,b=>[b.dataset.headerKey,b]));
    const list=this.el('div','header-custom-list'),size=this.selectOptions([['normal','Normale'],['large','Grande / touch']],p.size),form=this.el('form'),error=this.el('div','editor-error');
    let draft={order:[...p.order],hidden:[...p.hidden],icons:{...p.icons},size:p.size};
    this.field(form,'Dimensione indicatori',size);
    const render=()=>{
      list.replaceChildren();draft.order.forEach((key,i)=>{
        const button=buttons.get(key);if(!button)return;const row=this.el('div','header-custom-row'),label=this.el('div','header-custom-label'),shared=(this._headerBadges||[]).find(x=>x.btn===button),glyph=draft.icons[key]||button.dataset.defaultIcon;
        label.append(this.icon(glyph),this.el('strong','',button.dataset.headerLabel));row.append(label);
        const show=this.el('input');show.type='checkbox';show.checked=!draft.hidden.includes(key);this.field(row,'Mostra '+button.dataset.headerLabel,show);
        show.addEventListener('change',()=>{draft.hidden=show.checked?draft.hidden.filter(x=>x!==key):[...new Set([...draft.hidden,key])];});
        if(shared&&this._headerSettings?.[shared.entry.name]?.hidden)row.append(this.el('small','picker-summary','Nascosto anche nella configurazione condivisa'));
        const actions=this.el('div','layout-controls');
        const move=step=>{[draft.order[i],draft.order[i+step]]=[draft.order[i+step],draft.order[i]];render();};
        const up=this.mini('Sposta '+button.dataset.headerLabel+' prima','mdi:chevron-up',()=>move(-1)),down=this.mini('Sposta '+button.dataset.headerLabel+' dopo','mdi:chevron-down',()=>move(1));up.disabled=i===0;down.disabled=i===draft.order.length-1;actions.append(up,down);
        if(shared?.entry.kind!=='security'){
          const icon=this.el('input');icon.value=draft.icons[key]||button.dataset.defaultIcon;icon.addEventListener('change',()=>{draft.icons[key]=icon.value;render();});
          actions.append(this.mini('Cambia icona '+button.dataset.headerLabel,'mdi:palette-outline',()=>this.openIconPicker(icon)),this.mini('Ripristina icona '+button.dataset.headerLabel,'mdi:restore',()=>{delete draft.icons[key];render();}));
        }
        row.prepend(this.dragHandle(draft.order,i,row,render,'header'));row.append(actions);list.append(row);
      });
    };
    const reset=this.smallAction('Ripristina impostazioni','mdi:restore',()=>{draft=this.normalizeHeaderPresentation({},this._headerDefaultOrder||[]);size.value=draft.size;render();});
    const save=this.el('button','save','Salva header');save.type='submit';form.append(list,reset,error,save);
    form.addEventListener('submit',e=>{e.preventDefault();try{draft.size=size.value;localStorage.setItem('hki-header-v1:'+(this._hass?.user?.id||'anonymous'),JSON.stringify(this.normalizeHeaderPresentation(draft,this._headerDefaultOrder||[])));this.applyHeaderPresentation();dlg.close();}catch(err){error.textContent=err.message||String(err);}});
    dlg.append(this.el('p','hero-sub','Ordine, visibilità, dimensioni e icone sono personali per questo browser. Il profilo rimane sempre visibile. La sicurezza mantiene la sua icona dinamica; gli indicatori disattivati dall’amministratore restano nascosti.'),form);render();dlg.showModal();
  }
  chromeMode(search){
    const p=new URLSearchParams(search||'');if(p.has('disable_km'))return 'restore';
    const header=p.has('kiosk')||p.has('hide_header'),sidebar=p.has('kiosk')||p.has('hide_sidebar');
    return header&&sidebar?'both':header?'header':sidebar?'sidebar':'normal';
  }
  chromePath(path,mode){
    const url=new URL(path,'http://hki.local');
    for(const k of ['kiosk','hide_header','hide_sidebar','disable_km','cache','clear_km_cache'])url.searchParams.delete(k);
    if(mode==='restore')url.searchParams.set('disable_km','');
    if(mode==='both'||mode==='header')url.searchParams.set('hide_header','');
    if(mode==='both'||mode==='sidebar')url.searchParams.set('hide_sidebar','');
    return url.pathname+url.search+url.hash;
  }
  withChrome(path){
    if(typeof location==='undefined')return path;
    const mode=this.chromeMode(location.search);return mode==='normal'?path:this.chromePath(path,mode);
  }
  openChromeSettings(){
    this.closeHeaderPanel();const dlg=this.dialog('layout-subeditor','Barre Home Assistant'),form=this.el('form');
    const mode=this.selectOptions([['normal','Normale'],['header','Nascondi barra superiore'],['sidebar','Nascondi menu laterale'],['both','Nascondi entrambe'],['restore','Ripristina barre HA (disable_km)']],this.chromeMode(location.search));
    this.field(form,'Visualizzazione con Kiosk Mode',mode);
    const save=this.el('button','save','Applica e ricarica');save.type='submit';form.append(save);
    form.addEventListener('submit',e=>{e.preventDefault();location.href=this.chromePath(location.pathname+location.search+location.hash,mode.value==='normal'?'restore':mode.value);});
    const doc=this.el('a','','Istruzioni Kiosk Mode');doc.href='https://github.com/NemesisRE/kiosk-mode';doc.target='_blank';doc.rel='noopener noreferrer';
    const dependency=this.el('p','picker-summary','Verifica Kiosk Mode…');dependency.setAttribute('role','status');
    this.dependencyStatus(true).then(data=>{const s=data?.providers?.kiosk;dependency.textContent=s?.registered?'Kiosk Mode: risorsa registrata. Verifica visivamente il risultato.':s?.installed?'Kiosk Mode: file rilevato, da registrare nelle risorse.':'Kiosk Mode non rilevata tra le risorse note.';});
    dlg.append(dependency,this.smallAction('Gestisci estensioni','mdi:puzzle-outline',()=>this.openDependencies()),this.el('p','hero-sub','Per nascondere le barre separatamente è necessario installare Kiosk Mode come risorsa Home Assistant compatibile. HKI passa le opzioni documentate nell’URL, senza nascondere elementi HA con CSS fragile. Le opzioni si mantengono nei link HKI, non vengono memorizzate nella cache globale e non sono una protezione dei permessi.'),doc,form,this.smallAction('Schermo intero HKI','mdi:fullscreen',()=>{dlg.close();this.toggleFullscreen();}));dlg.showModal();
  }
  themePreference(){
    try{const p=JSON.parse(localStorage.getItem('hki-theme-v1:'+(this._hass?.user?.id||'anonymous'))||'{}');return {theme:['air','obsidian','glass'].includes(p.theme)?p.theme:'inherit',mode:['light','dark'].includes(p.mode)?p.mode:'auto'};}catch{return {theme:'inherit',mode:'auto'};}
  }
  themeVariables(theme,mode){
    const values={...theme,...theme?.modes?.[mode]};delete values.modes;
    return Object.fromEntries(Object.entries(values).filter(([k,v])=>/^[a-z][a-z0-9-]*$/.test(k)&&(typeof v==='string'||typeof v==='number')));
  }
  async loadThemeCatalog(){
    if(this._themeCatalog)return this._themeCatalog;
    if(!this._themeTask)this._themeTask=this._hass.callWS({type:'hki_lab/themes/get'}).then(data=>{this._themeCatalog=data;return data;}).finally(()=>{this._themeTask=null;});
    return this._themeTask;
  }
  applyLocalTheme(){
    if(!this._hass)return;
    const p=this.themePreference(),mode=p.mode==='auto'?(this._hass.themes?.darkMode?'dark':'light'):p.mode;
    const key=this._hass.user?.id+':'+p.theme+':'+mode;
    if(p.theme!=='inherit'&&!this._themeCatalog){
      if(!this._themeTask&&!this._themeLoadFailed)this.loadThemeCatalog().then(()=>this.applyLocalTheme()).catch(()=>{this._themeLoadFailed=true;});
      return;
    }
    if(this._appliedThemeKey===key)return;
    for(const k of this._localThemeKeys||[])this.style.removeProperty(k);
    this._localThemeKeys=[];
    const theme=this._themeCatalog?.[p.theme];
    if(theme&&p.theme!=='inherit'){
      for(const [k,v] of Object.entries(this.themeVariables(theme,mode))){const prop='--'+k;this.style.setProperty(prop,String(v));this._localThemeKeys.push(prop);}
      this.style.colorScheme=mode;
    }else this.style.removeProperty('color-scheme');
    this._appliedThemeKey=key;
  }
  async openThemes(){
    this.closeHeaderPanel();
    const dlg=this.dialog('layout-subeditor','Temi HKI'),form=this.el('form'),p=this.themePreference(),error=this.el('p','editor-error');
    error.setAttribute('role','alert');dlg.append(this.el('p','hero-sub','Scegli un tema locale per HKI oppure mantieni il tema attivo di Home Assistant. Non modifica YAML, altre dashboard o il tema globale.'),form,error);dlg.showModal();
    try{
      this._themeLoadFailed=false;const themes=await this.loadThemeCatalog();if(!dlg.open)return;
      const theme=this.selectOptions([['inherit','Tema Home Assistant'],...Object.keys(themes).map(k=>[k,'HKI '+k[0].toUpperCase()+k.slice(1)])],p.theme);
      const mode=this.selectOptions([['auto','Segui Home Assistant'],['light','Chiara'],['dark','Scura']],p.mode);
      this.field(form,'Tema',theme);this.field(form,'Modalità',mode);
      const preview=this.el('div','wizard-preview-card');preview.style.padding='18px';
      const render=()=>{
        mode.disabled=theme.value==='inherit';preview.replaceChildren();preview.removeAttribute('style');preview.style.padding='18px';
        const chosen=themes[theme.value],m=mode.value==='auto'?(this._hass.themes?.darkMode?'dark':'light'):mode.value;
        if(chosen)for(const [k,v] of Object.entries(this.themeVariables(chosen,m)))preview.style.setProperty('--'+k,String(v));
        preview.style.background='var(--primary-background-color)';preview.style.color='var(--primary-text-color)';
        preview.append(this.el('strong','','Anteprima · La mia casa'));
        const grid=this.el('div','wizard-preview-grid');
        for(const [name,icon] of [['Luci','mdi:lightbulb'],['Clima','mdi:thermometer'],['Tapparelle','mdi:blinds'],['Sicurezza','mdi:lock']]){
          const tile=this.el('div','wizard-preview-card');tile.style.background='var(--ha-card-background,var(--card-background-color))';tile.style.borderRadius='var(--ha-card-border-radius,16px)';tile.style.color='var(--primary-text-color)';tile.append(this.icon(icon),this.el('strong','',name));grid.append(tile);
        }preview.append(grid);
      };
      theme.addEventListener('change',render);mode.addEventListener('change',render);render();
      const save=this.el('button','save','Salva tema');save.type='submit';form.append(preview,save);
      form.addEventListener('submit',e=>{e.preventDefault();try{localStorage.setItem('hki-theme-v1:'+(this._hass.user?.id||'anonymous'),JSON.stringify({theme:theme.value,mode:mode.value}));this.applyLocalTheme();dlg.close();}catch(e){error.textContent=e.message||String(e);}});
    }catch(e){error.textContent='Temi non disponibili: '+(e.message||String(e));}
  }
  normalizePreferences(raw){
    const p=raw&&typeof raw==='object'?raw:{};
    return {density:['compact','comfortable'].includes(p.density)?p.density:'comfortable',nav:['bottom','top','hidden'].includes(p.nav)?p.nav:'hidden',batteryThreshold:[10,15,20,25,30].includes(p.batteryThreshold)?p.batteryThreshold:20,deviceProfile:['auto','phone','wall','desktop'].includes(p.deviceProfile)?p.deviceProfile:'auto',cardProfile:['accessible','native','community'].includes(p.cardProfile)?p.cardProfile:'accessible'};
  }
  preferences(){
    const key='hki-ui-v1:'+ (this._hass?.user?.id || 'anonymous');
    try{return this.normalizePreferences(JSON.parse(localStorage.getItem(key)||'{}'));}
    catch{return this.normalizePreferences({});}
  }
  applyPreferences(){
    const p=this.preferences();
    this.dataset.density=p.density;this.dataset.deviceProfile=p.deviceProfile;this._cardProfile=p.cardProfile;
    // Ignore legacy standalone theme preferences. Theme CSS variables inherit from HA.
    delete this.dataset.palette;delete this.dataset.style;
    if(this._nav){const chrome=typeof location==='undefined'?'normal':this.chromeMode(location.search);const placement=(p.deviceProfile==='wall'||['header','both'].includes(chrome))&&p.nav==='hidden'?'bottom':p.nav;this._nav.dataset.placement=placement;if(placement==='top')this._shell.prepend(this._nav);else this._shell.append(this._nav);}
    this.applyHeaderPresentation();
  }
  openPreferences(){
    this.closeHeaderPanel();
    const p=this.preferences(),dlg=this.dialog('layout-subeditor','Aspetto e navigazione'),form=this.el('form');
    const profile=this.selectOptions([['auto','Automatico (responsive)'],['phone','Smartphone'],['wall','Tablet a parete'],['desktop','PC']],p.deviceProfile);this.field(form,'Profilo di questo dispositivo',profile);
    const density=this.selectOptions([['comfortable','Comoda'],['compact','Compatta']],p.density);this.field(form,'Densità',density);
    const nav=this.selectOptions([['hidden','Solo navigazione Home Assistant'],['top','Navigazione HKI in alto'],['bottom','Navigazione HKI in basso']],p.nav);this.field(form,'Navigazione',nav);
    const cardProfile=this.selectOptions([['accessible','HKI – compatibilità attuale'],['native','Home Assistant – card native'],['community','Community – Bubble, ApexCharts, Camera']],p.cardProfile);this.field(form,'Stile delle card automatiche',cardProfile);
    form.append(this.el('p','picker-summary','Native: nessuna estensione. Community: usa le estensioni disponibili e ripiega sulle card native se mancano. Le scelte esplicite delle singole card restano invariate. Mushroom rimane una scelta esplicita per i problemi di accessibilità noti.'));
    const threshold=this.selectOptions([10,15,20,25,30].map(n=>[String(n),n+'%']),String(p.batteryThreshold));this.field(form,'Avviso batteria a',threshold);
    const save=this.el('button','save','Salva preferenze');save.type='submit';const error=this.el('div','editor-error');
    form.append(this.el('p','hero-sub','HKI segue il tema attivo di Home Assistant oppure il tema locale scelto in Temi HKI. Profilo dispositivo, densità, navigazione e soglia batteria sono preferenze personali di questo browser. Tablet a parete aumenta i controlli touch e mantiene la navigazione HKI visibile.'),error,save);
    form.addEventListener('submit',e=>{e.preventDefault();try{localStorage.setItem('hki-ui-v1:'+ (this._hass?.user?.id || 'anonymous'),JSON.stringify(this.normalizePreferences({density:density.value,nav:nav.value,batteryThreshold:Number(threshold.value),deviceProfile:profile.value,cardProfile:cardProfile.value})));const changed=p.cardProfile!==cardProfile.value;this.applyPreferences();dlg.close();if(changed){this.renderSections();this.refresh();}else this.refreshHealth();}catch(err){error.textContent=err.message || String(err);}});
    dlg.append(form);dlg.showModal();
  }
  async openPageManager(){
    if(!this._hass?.user?.is_admin)return;
    this.closeHeaderPanel();await this.loadLayout(true);
    const dlg=this.dialog('layout-subeditor','Gestisci pagine'),list=this.el('div','page-manager-list'),error=this.el('div','editor-error');
    const request=async(data)=>{
      try{error.textContent='';const result=await this._hass.callWS({type:'hki_lab/pages/manage',...data});this._pages=result.pages;this.renderPageLinks();return true;}
      catch(e){error.textContent=e.message || String(e);return false;}
    };
    const editPage=page=>{
      const sub=this.dialog('layout-subeditor',page?'Modifica pagina':'Nuova pagina'),form=this.el('form'),name=this.el('input'),icon=this.el('input');
      name.required=true;name.maxLength=60;name.value=page?.name || '';icon.maxLength=80;icon.value=page?.icon || 'mdi:view-dashboard-outline';
      this.field(form,'Nome',name);this.field(form,'Icona MDI',icon);
      const floor=this.el('input');floor.value=page?.floor || '';floor.maxLength=60;floor.placeholder='Es. Piano terra, Primo piano';this.field(form,'Piano / gruppo stanze',floor);
      const save=this.el('button','save','Salva');save.type='submit';const subError=this.el('div','editor-error');form.append(subError,save);
      form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;if(await request({operation:page?'update':'create',...(page?{page_id:page.id}:{}),name:name.value.trim(),icon:icon.value.trim(),floor:floor.value.trim()})){sub.close();render();}else{subError.textContent=error.textContent;save.disabled=false;}});
      sub.append(form);sub.showModal();
    };
    const render=()=>{
      list.replaceChildren();
      for(const page of this._pages){
        const row=this.el('div','page-manager-row');row.append(this.icon(page.icon || 'mdi:view-dashboard-outline'),this.el('strong','',page.name+(page.floor?' · '+page.floor:'')));
        const open=this.smallAction('Apri','mdi:arrow-right',()=>{location.href=this.pagePath(page.id);});
        const actions=this.el('div','layout-controls');
        actions.append(this.mini('Modifica','mdi:pencil-outline',()=>editPage(page)),this.mini('Elimina','mdi:delete-outline',async()=>{
          if(!confirm('Eliminare la pagina '+page.name+' e il relativo layout?'))return;
          if(await request({operation:'delete',page_id:page.id})){if(this.layoutKey()===page.id){location.href=this.withChrome(this.dashboardPath('menu'));return;}render();}
        }));
        row.append(open,actions);list.append(row);
      }
      if(!this._pages.length)list.append(this.el('p','empty-note','Nessuna pagina personalizzata.'));
    };
    const auto=this.smallAction('Genera dalle stanze','mdi:floor-plan',()=>this.openAreaGenerator(()=>render()));
    dlg.append(this.el('p','hero-sub','Crea pagine per stanza o categoria. I layout vengono salvati separatamente.'),this.smallAction('Nuova pagina','mdi:plus',()=>editPage(null)),auto,list,error);
    render();dlg.showModal();
  }
  searchDevices(query='',domain='',status='all'){
    const q=query.toLocaleLowerCase('it').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const normalize=s=>String(s).toLocaleLowerCase('it').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return Object.entries(this._hass?.states || {}).filter(([id,e])=>{
      if(!/^(light|switch|cover|climate|camera|media_player|vacuum|alarm_control_panel|lock|sensor|binary_sensor|person|scene|script|automation|input_boolean|input_number|number|select|weather|calendar)\./.test(id))return false;
      if(domain&&!id.startsWith(domain+'.'))return false;
      if(status==='offline'&&!['unavailable','unknown'].includes(e.state))return false;
      return !q||normalize(id+' '+(e.attributes?.friendly_name || '')).includes(q);
    }).sort(([a],[b])=>this.cardName(a).localeCompare(this.cardName(b),'it'));
  }
  openDeviceSearch(){
    if(!this._hass)return;this.closeHeaderPanel();
    const dlg=this.dialog('layout-editor','Cerca dispositivi'),search=this.el('input','catalog-search');
    search.type='search';search.placeholder='Nome o ID entità';search.setAttribute('aria-label','Cerca dispositivi');
    const domain=this.selectOptions([['','Tutti i dispositivi'],...Array.from(new Set(this.searchDevices().map(([id])=>id.split('.')[0]))).sort().map(x=>[x,({light:'Luci',switch:'Interruttori',climate:'Climatizzazione',cover:'Tapparelle',camera:'Telecamere',sensor:'Sensori',binary_sensor:'Sensori binari',person:'Persone',media_player:'Multimedia',alarm_control_panel:'Allarmi',vacuum:'Robot aspirapolvere'})[x]||x])],'');
    const status=this.selectOptions([['all','Tutti gli stati'],['offline','Non disponibili / sconosciuti']],'all');
    domain.setAttribute('aria-label','Tipo dispositivo');status.setAttribute('aria-label','Stato dispositivo');
    const count=this.el('p','layout-description'),list=this.el('div','search-results');
    const render=()=>{
      const results=this.searchDevices(search.value,domain.value,status.value);
      count.textContent=results.length+' risultati'+(results.length>100?' · primi 100 visualizzati':'');list.replaceChildren();
      for(const [id,e] of results.slice(0,100)){
        const row=this.el('button','search-result');row.type='button';
        const glyph=e.attributes?.icon || this.catalog().find(t=>t.type===id.split('.')[0])?.icon || 'mdi:information-outline';
        const labels=this.el('div','advanced-labels');labels.append(this.el('strong','advanced-name',this.cardName(id)),this.el('span','advanced-state',id));
        let state;try{state=this._hass.formatEntityState(e);}catch{state=this.advancedLabel(e.state);}
        row.append(this.icon(glyph),labels,this.el('span','advanced-state',state),this.icon('mdi:chevron-right'));
        row.addEventListener('click',()=>{dlg.close();this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:id},bubbles:true,composed:true}));});
        list.append(row);
      }
    };
    search.addEventListener('input',render);domain.addEventListener('change',render);status.addEventListener('change',render);
    dlg.append(search,domain,status,count,list);render();dlg.showModal();search.focus();
  }
  setupHomeSelection(inventory,selected){
    const rooms=inventory.areas.filter(a=>selected.has(a.id));
    const pool=rooms.length?rooms.flatMap(a=>a.entities):inventory.entities;
    const compatible=new Set(inventory.entities);
    return [...new Set(pool)].filter(id=>compatible.has(id)).sort().slice(0,500);
  }
  setupPreviewCards(parent,title,sections){
    const block=this.el('section','wizard-room');block.append(this.el('h3','',title));
    const grid=this.el('div','wizard-preview-grid');
    for(const section of sections||[]){
      const panel=this.el('div','wizard-preview-card'),head=this.el('div','preview-entity');
      head.append(this.icon(section.icon||'mdi:view-dashboard-outline'),this.el('strong','',section.title));panel.append(head);
      const cards=section.type==='entities'?section.entities||[]:section.items||[];
      if(section.type==='quick')panel.append(this.el('small','picker-summary','Azioni rapide · da configurare'));
      for(const entry of cards.slice(0,6)){
        const id=typeof entry==='string'?entry:entry.entity;
        const row=this.el('div','preview-entity');row.append(this.icon(this.entityGlyph(id)),this.el('span','',this.cardName(entry)));panel.append(row);
      }
      if(cards.length>6)panel.append(this.el('small','picker-summary','+'+(cards.length-6)+' altre card'));
      grid.append(panel);
    }
    block.append(grid);parent.append(block);
  }
  async openFirstSetup(){
    if(!this._hass?.user?.is_admin||this._setupDialog?.open)return;
    this.closeHeaderPanel();
    const dlg=this.dialog('setup-wizard','Configura la casa');this._setupDialog=dlg;
    const progress=this.el('div','wizard-progress'),body=this.el('div','wizard-body'),error=this.el('div','editor-error'),status=this.el('p','picker-summary'),footer=this.el('div','editor-footer');
    error.setAttribute('role','alert');status.setAttribute('role','status');
    dlg.append(progress,body,status,error,footer);dlg.addEventListener('close',()=>{if(this._setupDialog===dlg)this._setupDialog=null;},{once:true});dlg.showModal();
    let data=null,step=0,selected=new Set(),existing=new Set(),home=true,homeExists=false,homeIds=[],customHome=false,plan=null,busy=false,autoHeader=true,autoKeys=[];
    const rpc=(type,extra={})=>this._hass.callWS({type,...extra});
    const names=['Stanze e piani','Dispositivi e Home','Anteprima e conferma'];
    const payload=()=>({areas:[...selected],create_home:home,home_entities:home?homeIds:[],auto_header:autoHeader?autoKeys:[]});
    const reload=async(initial=false)=>{
      data=await rpc('hki_lab/setup/inventory');
      this._areas=data.areas;
      selected=new Set([...selected].filter(id=>data.areas.some(a=>a.id===id)));
      if(initial){
        let current;try{current=await rpc('hki_lab/layout/get',{view:'home'});}catch(e){data=null;throw e;}
        existing=new Set(current.pages.map(p=>p.area_id).filter(Boolean));
        selected=new Set(data.areas.filter(a=>a.entities.length&&!existing.has(a.id)).map(a=>a.id).slice(0,Math.max(0,20-current.pages.length)));
        home=current.sections===null;
        data.homeExists=!home;
        homeExists=!home;
        autoKeys=(this.config.header_badges||[]).filter(entry=>this.headerAutoEligible(entry,Object.prototype.hasOwnProperty.call(current.header||{},entry.name))&&HkiLabCard.defaultHeaderBadges().some(b=>b.name===entry.name)).map(entry=>entry.name);
      }else data.homeExists=homeExists;
      if(!customHome)homeIds=this.setupHomeSelection(data,selected);else{const available=new Set(data.entities);homeIds=homeIds.filter(id=>available.has(id));}
    };
    const run=async(fn)=>{
      if(busy)return;busy=true;body.inert=true;error.textContent='';status.textContent='Operazione in corso…';footer.querySelectorAll('button').forEach(b=>b.disabled=true);
      try{await fn();status.textContent='';}catch(e){error.textContent=e.message||String(e);status.textContent='';}
      finally{busy=false;body.inert=false;if(dlg.open)render();}
    };
    const createRegistry=kind=>{
      const sub=this.dialog('layout-subeditor',kind==='floor'?'Nuovo piano':'Nuova stanza'),form=this.el('form'),name=this.el('input'),err=this.el('p','editor-error');
      err.setAttribute('role','alert');name.required=true;name.maxLength=60;this.field(form,kind==='floor'?'Nome piano':'Nome stanza',name);
      let floor,level;
      if(kind==='area'){floor=this.selectOptions([['','Nessun piano'],...data.floors.map(f=>[f.id,f.name])],'');this.field(form,'Piano',floor);}
      else{level=this.el('input');level.type='number';level.min='-20';level.max='100';level.step='1';level.placeholder='Facoltativo';this.field(form,'Numero piano',level);}
      const save=this.el('button','save',kind==='floor'?'Crea piano in Home Assistant':'Crea stanza in Home Assistant');save.type='submit';form.append(err,save);
      form.addEventListener('submit',async e=>{
        e.preventDefault();const title=name.value.trim();if(!title)return;save.disabled=true;
        try{
          const created=await rpc('config/'+kind+'_registry/create',{name:title,...(kind==='area'&&floor.value?{floor_id:floor.value}:{}),...(kind==='floor'&&level.value!==''?{level:Number(level.value)}:{})});
          const newId=created?.area_id;
          sub.close();await run(async()=>{await reload();if(kind==='area'&&newId)selected.add(newId);if(!customHome)homeIds=this.setupHomeSelection(data,selected);});
        }catch(e){err.textContent=e.message||String(e);save.disabled=false;}
      });
      sub.append(this.el('p','wizard-note','Questa operazione crea un elemento reale nel registro Home Assistant. Rimane salvato anche se chiudi l’assistente.'),form);sub.showModal();
    };
    const render=()=>{
      if(!dlg.open)return;
      progress.replaceChildren();body.replaceChildren();footer.replaceChildren();
      for(const [i,name] of names.entries()){
        const item=this.el('div','wizard-step');if(i===step)item.setAttribute('aria-current','step');
        item.append(this.el('strong','',String(i+1)),this.el('span','',name));progress.append(item);
      }
      if(!data){body.append(this.el('p','hero-sub','Non è stato possibile caricare la configurazione della casa.'));footer.append(this.smallAction('Riprova','mdi:refresh',()=>run(()=>reload(true))));return;}
      if(step===0){
        body.append(this.el('h3','','Organizza la tua casa'),this.el('p','hero-sub','Seleziona le stanze da aggiungere a HKI oppure creane di nuove. Puoi proseguire anche senza stanze.'));
        const actions=this.el('div','picker-tools');
        actions.append(this.smallAction('Nuova stanza','mdi:plus',()=>createRegistry('area')),this.smallAction('Nuovo piano','mdi:stairs',()=>createRegistry('floor')));
        body.append(actions);
        const rooms=this.el('div','setup-summary');
        for(const area of data.areas){
          const row=this.el('div','wizard-room'),top=this.el('div','wizard-room-top'),check=this.el('input');check.type='checkbox';check.checked=selected.has(area.id);check.disabled=existing.has(area.id);
          this.field(top,area.name+' · '+area.entities.length+' entità'+(existing.has(area.id)?' · pagina già presente':''),check);
          check.addEventListener('change',()=>{if(check.checked&&selected.size>=20){check.checked=false;error.textContent='Seleziona al massimo 20 stanze.';return;}if(check.checked)selected.add(area.id);else selected.delete(area.id);if(!customHome)homeIds=this.setupHomeSelection(data,selected);});
          row.append(top);
          const floor=this.selectOptions([['','Nessun piano'],...data.floors.map(f=>[f.id,f.name])],area.floor_id||'');this.field(row,'Piano di '+area.name,floor);
          floor.addEventListener('change',()=>{if(!confirm('Aggiornare il piano della stanza '+area.name+' in Home Assistant?')){floor.value=area.floor_id||'';return;}run(async()=>{await rpc('config/area_registry/update',{area_id:area.id,floor_id:floor.value||null});await reload();});});
          rooms.append(row);
        }
        if(!data.areas.length)rooms.append(this.el('p','empty-note','Non ci sono ancora stanze. Puoi crearle qui oppure generare soltanto la Home.'));
        body.append(rooms,this.el('p','wizard-note','Stanze e piani creati o modificati qui vengono salvati subito in Home Assistant. Le pagine HKI vengono create solo alla conferma finale.'));
      }else if(step===1){
        body.append(this.el('h3','','Scegli i dispositivi'),this.el('p','hero-sub',data.unassigned.length+' entità compatibili senza stanza · '+data.assignable.length+' assegnabili dal registro.'));
        if(data.areas.length&&data.assignable.length){
          const assign=this.el('div','wizard-room'),target=this.selectOptions(data.areas.map(a=>[a.id,a.name]),data.areas.find(a=>selected.has(a.id))?.id||data.areas[0].id);
          this.field(assign,'Assegna a una stanza',target);
          assign.append(this.smallAction('Scegli entità senza stanza','mdi:playlist-plus',()=>this.openEntityPicker({title:'Assegna entità senza stanza',ids:data.assignable,multiple:true,limit:200,apply:values=>{
            if(!values.length)return;const area=data.areas.find(a=>a.id===target.value);
            if(!confirm('Assegnare '+values.length+' entità a '+area.name+' in Home Assistant?'))return;
            run(async()=>{try{await rpc('hki_lab/setup/assign',{area_id:area.id,entities:values});}finally{await reload();}});
          }})));
          body.append(assign);
        }else if(data.unassigned.length)body.append(this.el('p','wizard-note','Le entità non assegnate possono comunque essere utilizzate nella Home. Per associarle a una stanza serve una stanza esistente e una voce nel registro entità.'));
        const box=this.el('div','wizard-room'),check=this.el('input');check.type='checkbox';check.checked=home;check.disabled=data.homeExists;this.field(box,'Crea anche la Home se non è già personalizzata',check);
        check.addEventListener('change',()=>{home=check.checked;render();});
        if(data.homeExists)box.append(this.el('p','picker-summary','La Home esiste già e sarà conservata.'));
        else if(home){
          box.append(this.el('p','picker-summary',homeIds.length+' entità selezionate · fino a 6 card per categoria nella Home.'));
          box.append(this.smallAction('Scegli entità Home','mdi:magnify',()=>this.openEntityPicker({title:'Entità della Home',ids:data.entities,selected:homeIds,multiple:true,limit:500,apply:values=>{homeIds=values;customHome=true;render();}})),
            this.smallAction('Tutte le entità compatibili','mdi:check-all',()=>{homeIds=data.entities.slice(0,500);customHome=true;render();}),
            this.smallAction('Ripristina suggerimenti','mdi:restore',()=>{customHome=false;homeIds=this.setupHomeSelection(data,selected);render();}));
        }
        body.append(box);
        const indicators=this.el('div','wizard-room'),autoCheck=this.el('input');autoCheck.type='checkbox';autoCheck.checked=autoHeader&&autoKeys.length>0;autoCheck.disabled=!autoKeys.length;
        this.field(indicators,'Configura automaticamente gli indicatori mancanti',autoCheck);autoCheck.addEventListener('change',()=>{autoHeader=autoCheck.checked;});
        indicators.append(this.el('p','header-auto-summary',autoKeys.length?autoKeys.length+' indicatori da analizzare · le associazioni già salvate saranno conservate.':'Gli indicatori già configurati saranno conservati. Puoi modificarli dalle impostazioni HKI.'));
        body.append(indicators,this.el('p','wizard-note','L’assegnazione riguarda solo entità senza stanza: non sposta dispositivi già associati e non invia comandi.'));
      }else{
        body.append(this.el('h3','','Controlla la tua dashboard'));
        if(!plan)body.append(this.el('p','hero-sub','Anteprima non disponibile. Torna indietro e riprova.'));
        else{
          body.append(this.el('p','hero-sub',plan.rooms.length+' nuove pagine · '+(plan.home?'nuova Home':plan.home_exists?'Home esistente conservata':'nessuna Home da creare')+'. Le pagine già presenti non vengono sovrascritte.'));
          if(plan.home)this.setupPreviewCards(body,'Home',plan.home);
          for(const room of plan.rooms)this.setupPreviewCards(body,(room.floor?room.floor+' · ':'')+room.name,room.sections);
          const header=Object.entries(plan.header||{});
          if(header.length){const block=this.el('section','wizard-room'),grid=this.el('div','header-auto-grid');block.append(this.el('h3','','Indicatori superiori · '+header.length+' da configurare'));
            for(const [name,proposal] of header){const row=this.el('div','header-auto-row');row.append(this.el('strong','',name),this.el('p','header-auto-summary',proposal.entities.length+' entità'),this.headerProposalDetails(name,proposal,plan.header_totals?.[name],plan.header_alarm_count));grid.append(row);}
            block.append(grid);body.append(block);
          }
          if(!plan.home&&!plan.rooms.length&&!header.length)body.append(this.el('p','empty-note','Nessuna nuova configurazione da creare. Torna indietro per modificare la selezione.'));
          body.append(this.el('p','wizard-note','Anteprima della struttura e delle entità, senza attivare i dispositivi. Le card reali seguiranno il tema e il renderer di Home Assistant.'));
        }
      }
      const back=this.smallAction('Indietro','mdi:chevron-left',()=>{if(step>0){step--;plan=null;error.textContent='';render();}});back.disabled=step===0||busy;
      const next=this.el('button','save',step===2?'Genera dashboard':'Avanti');next.type='button';
      next.disabled=busy||(step===2&&(!plan||(!plan.home&&!plan.rooms.length&&!Object.keys(plan.header||{}).length)));
      next.addEventListener('click',()=>run(async()=>{
        if(step===0){step=1;return;}
        if(step===1){
          if(!selected.size&&(!home||!homeIds.length)&&!(autoHeader&&autoKeys.length))throw Error('Seleziona almeno una stanza, alcune entità della Home o gli indicatori mancanti.');
          plan=await rpc('hki_lab/setup/preview',payload());step=2;return;
        }
        if(!plan)return;
        try{
          const result=await rpc('hki_lab/setup/create',{...payload(),signature:plan.signature});
          dlg.close();await this.loadLayout(true);
          if(result.home_created&&this.layoutKey()!=='home')location.href=this.withChrome(this.dashboardPath('home'));
        }catch(e){plan=null;step=1;throw e;}
      }));
      footer.append(back,next);
      if(step===0)footer.prepend(this.smallAction('Layout manuale','mdi:view-dashboard-edit-outline',()=>{dlg.close();this.openLayoutEditor();}),this.smallAction('Estensioni facoltative','mdi:puzzle-outline',()=>this.openDependencies()));
    };
    await run(()=>reload(true));
  }
  openAreaGenerator(changed){
    const dlg=this.dialog('layout-subeditor','Genera pagine delle stanze'),list=this.el('div','setup-summary'),selected=new Set(),error=this.el('div','editor-error');
    const existing=new Set((this._pages || []).map(p=>p.area_id).filter(Boolean));
    for(const area of this._areas || []){
      const label=this.el('label','inline-check'),check=this.el('input');check.type='checkbox';check.disabled=existing.has(area.id)||!area.entities.length;
      check.checked=!check.disabled;if(check.checked)selected.add(area.id);
      check.addEventListener('change',()=>check.checked?selected.add(area.id):selected.delete(area.id));
      label.append(check,this.el('span','',area.name+' · '+area.entities.length+' entità'+(existing.has(area.id)?' · già creata':'')));list.append(label);
    }
    const save=this.smallAction('Crea pagine','mdi:plus',async()=>{if(!selected.size)return;save.disabled=true;try{
      const result=await this._hass.callWS({type:'hki_lab/pages/from_areas',areas:[...selected]});this._pages=result.pages;this.renderPageLinks();dlg.close();changed();
    }catch(e){error.textContent=e.message || String(e);save.disabled=false;}});
    save.disabled=!list.children.length;dlg.append(this.el('p','hero-sub','Crea pagine separate con le entità delle aree esistenti. Non modifica pagine già generate.'),list,save,error);dlg.showModal();
  }
  dependencySpecs(){
    return [
      ['kiosk','Kiosk Mode',null,'https://github.com/NemesisRE/kiosk-mode','Nascondi le barre native di Home Assistant'],
      ['mushroom','Mushroom','mushroom-climate-card','https://github.com/piitaya/lovelace-mushroom','Card alternative · accessibilità limitata'],
      ['bubble','Bubble Card','bubble-card','https://github.com/Clooos/Bubble-Card','Controlli e popup alternativi'],
      ['apex','ApexCharts','apexcharts-card','https://github.com/RomRider/apexcharts-card','Grafici avanzati opzionali'],
      ['button','Button Card','button-card','https://github.com/custom-cards/button-card','Pulsanti personalizzabili'],
      ['advanced_camera','Advanced Camera Card','advanced-camera-card','https://github.com/dermotduffy/advanced-camera-card','Telecamere avanzate']
    ];
  }
  async dependencyStatus(force=false){
    if(this._dependencyTask)return this._dependencyTask;
    if(this._dependencyInventory&&!force)return this._dependencyInventory;
    this._dependencyTask=(async()=>{try{const result=await this._hass.callWS({type:'hki_lab/install/status'});this._dependencyInventory=result;return result;}catch{return null;}finally{this._dependencyTask=null;}})();
    return this._dependencyTask;
  }
  async openDependencies(){
    this.closeHeaderPanel();
    const dlg=this.dialog('layout-subeditor','Card e dipendenze'),list=this.el('div','layout-list'),summary=this.el('p','hero-sub'),error=this.el('p','editor-error');
    error.setAttribute('role','alert');summary.setAttribute('role','status');
    let running=false;
    const scan=async()=>{
      if(running)return;running=true;list.replaceChildren();summary.textContent='Verifica delle risorse…';error.textContent='';
      try{
        const data=await this.dependencyStatus(true);
        if(!data){summary.textContent='Verifica non disponibile: aggiorna anche l’integrazione HKI.';return;}
        summary.textContent=(data.resource_mode==='storage'?'Risorse gestite da Home Assistant · nessuno YAML richiesto.':data.resource_mode==='yaml'?'Risorse YAML: HKI non modifica la configurazione esistente.':'Modalità risorse non disponibile.')+' Tutte le estensioni sono facoltative.';
        for(const [key,name,tag,url,description] of this.dependencySpecs()){
          const row=this.el('div','layout-section'),status=data.providers[key]||{},loaded=tag&&!!customElements.get(tag);
          row.append(this.el('strong','',name),this.el('p','layout-description',description),
            this.el('p','picker-summary',loaded?'Caricata nel browser':status.registered?'Risorsa registrata · caricamento da verificare':status.installed?'File presente · non registrato':'Non rilevata · HKI funziona senza questa estensione'));
          const actions=this.el('div','picker-tools');
          if(status.can_register&&this._hass.user?.is_admin)actions.append(this.smallAction('Registra '+name,'mdi:plus',async()=>{try{
            await this._hass.callWS({type:'hki_lab/install/register',provider:key});await scan();error.textContent='Risorsa registrata. Ricarica Home Assistant per caricarla.';
          }catch(e){error.textContent=e.message||String(e);}}));
          if(!status.installed&&!status.registered&&!loaded){
            if(data.hacs){const link=this.el('a','','Cerca in HACS');link.href='/hacs';actions.append(link);}
            const guide=this.el('a','','Istruzioni '+name);guide.href=url;guide.target='_blank';guide.rel='noopener noreferrer';actions.append(guide);
          }
          row.append(actions);list.append(row);
        }
      }finally{running=false;}
    };
    dlg.append(this.el('p','hero-sub','Il renderer HKI è incluso. Installa soltanto le estensioni che ti servono; HKI rileva quelle già presenti e può registrare i moduli HACS disponibili in modalità storage.'),summary,list,error,this.smallAction('Verifica di nuovo','mdi:refresh',scan),this.smallAction('Ricarica Home Assistant','mdi:reload',()=>location.reload()));dlg.showModal();await scan();
  }
  managedKind(kind){return ['climate','cover','light','media_player','vacuum','alarm_control_panel','camera','presence','slider','energy'].includes(kind);}
  accessibleKind(kind){return ['climate','cover','light','media_player','vacuum','alarm_control_panel','presence','slider'].includes(kind);}
  resolveCardRenderer(kind,renderer,profile=this._cardProfile||'accessible'){
    if(renderer!=='auto')return renderer;
    if(profile==='community'){
      if(['light','cover','climate','media_player'].includes(kind))return 'bubble';
      if(kind==='energy')return 'apex';
      if(kind==='camera')return 'advanced_camera';
    }
    if(profile==='accessible'&&this.accessibleKind(kind))return 'accessible';
    return 'native';
  }
  managedRenderers(kind){
    if(!this.managedKind(kind))return [];
    const items=[['auto','Automatico – stile del dispositivo'],['native','Home Assistant – nativa'],['hki','HKI – dettagliata']];
    if(this.accessibleKind(kind))items.splice(1,0,['accessible','HKI accessibile'],['mushroom','Mushroom – compatibilità (accessibilità limitata)']);
    if(kind==='energy')return [['auto','Automatico – stile del dispositivo'],['native','Home Assistant – storico'],['apex','ApexCharts (opzionale)'],['hki','HKI – storico']];
    if(['climate','cover','light','media_player','slider'].includes(kind))items.splice(1,0,['bubble','Bubble Card']);
    if(kind==='climate')items.splice(2,0,['thermostat','Home Assistant – termostato circolare']);
    if(kind==='camera')items.splice(1,0,['advanced_camera','Advanced Camera Card']);
    if(['light','cover','presence','media_player','vacuum','climate'].includes(kind))items.splice(1,0,['button','Button Card']);
    return items;
  }
  mushroomType(kind){
    return ({climate:'mushroom-climate-card',cover:'mushroom-cover-card',light:'mushroom-light-card',media_player:'mushroom-media-player-card',vacuum:'mushroom-vacuum-card',alarm_control_panel:'mushroom-alarm-control-panel-card',presence:'mushroom-person-card',slider:'mushroom-number-card'})[kind] || '';
  }
  async loadCommunity(tag,path){
    if(customElements.get(tag))return true;
    const provider=({'mushroom-climate-card':'mushroom','bubble-card':'bubble','apexcharts-card':'apex','button-card':'button','advanced-camera-card':'advanced_camera'})[tag];
    if(!provider)return false;
    const data=await this.dependencyStatus(),status=data?.providers?.[provider];
    if(customElements.get(tag))return true;
    // HA loads registered resources. Do not fetch absent files or load a second copy.
    if(status?.registered){
      await Promise.race([customElements.whenDefined(tag),new Promise(resolve=>setTimeout(resolve,1500))]);
      return !!customElements.get(tag);
    }
    if(!status?.lab_module||status.lab_module!==path)return false;
    window.__hkiCommunityLoads ||= {};
    window.__hkiCommunityLoads[tag] ||= (async()=>{try{await import(path);return !!customElements.get(tag);}catch{return false;}})();
    const loaded=await window.__hkiCommunityLoads[tag];
    if(!loaded)delete window.__hkiCommunityLoads[tag];
    return loaded;
  }
  async loadMushroom(){return this.loadCommunity('mushroom-climate-card','/local/hki-vendor/mushroom-5.4.0.js');}
  cameraSupportsStream(entity){return !!entity&&!this._stillCameras?.has(entity.entity_id)&&(Number(entity.attributes?.supported_features || 0)&2)===2;}
  managedConfig(kind,entry,renderer,entity){
    const a=entity?.attributes || {},f=n=>this.advancedFeature(a,n),cap=this.lightCaps(a);
    const common={entity:entry.entity,...(entry.name?{name:entry.name}:{})};
    const info={action:'more-info'};
    const type=this.mushroomType(kind);
    if(kind==='camera'&&!this.cameraSupportsStream(entity))return {...common,type:'picture-entity',camera_view:'auto',show_state:false,show_name:true,tap_action:{action:'none'},hold_action:{action:'none'},double_tap_action:{action:'none'}};
    if(renderer==='advanced_camera'&&kind==='camera')return {type:'custom:advanced-camera-card',cameras:[{camera_entity:entry.entity,...(entry.name?{title:entry.name}:{})}]};
    if(renderer==='button')return {...common,type:'custom:button-card',...(entry.icon?{icon:entry.icon}:{}),show_state:true,show_name:true,color_type:'icon',tap_action:info,hold_action:info,styles:{card:[{padding:'14px'},{'border-radius':'var(--ha-card-border-radius, 16px)'}],grid:[{'grid-template-areas':'"i n" "i s"'},{'grid-template-columns':'42px 1fr'}],name:[{'justify-self':'start'},{'font-weight':'600'}],state:[{'justify-self':'start'},{'font-size':'12px'}],icon:[{width:'28px'}]}};
    if(renderer==='apex'&&kind==='energy')return {type:'custom:apexcharts-card',graph_span:'24h',header:{show:true,title:entry.name || entity?.attributes?.friendly_name || entry.entity,show_states:true,colorize_states:true},series:[{entity:entry.entity,type:'area'}]};
    if(renderer==='bubble'){
      const card_type=({climate:'climate',cover:'cover',media_player:'media-player'})[kind] || 'button';
      return {...common,type:'custom:bubble-card',card_type,...(card_type==='button'?{button_type:kind==='slider'||cap.brightness?'slider':'switch'}:{}),tap_action:info,hold_action:info,...(entry.icon?{icon:entry.icon}:{})};
    }
    if(kind==='energy')return {type:'history-graph',entities:[entry.entity],hours_to_show:24,title:entry.name || entity?.attributes?.friendly_name || entry.entity};
    if(renderer==='mushroom'&&type){
      const config={...common,type:'custom:'+type,tap_action:info,hold_action:info};
      if(entry.icon)config.icon=entry.icon;
      if(kind==='climate')Object.assign(config,{show_temperature_control:f(1)||f(2),hvac_modes:Array.isArray(a.hvac_modes)?a.hvac_modes:[]});
      if(kind==='cover')Object.assign(config,{show_buttons_control:f(1)||f(2)||f(8),show_position_control:f(4),show_tilt_position_control:f(128)});
      if(kind==='light')Object.assign(config,{show_brightness_control:cap.brightness,show_color_control:cap.rgb,show_color_temp_control:cap.kelvin,use_light_color:true,collapsible_controls:false});
      if(kind==='media_player')Object.assign(config,{use_media_info:true,show_volume_level:true,media_controls:['on_off','previous','play_pause_stop','next'],volume_controls:['volume_mute','volume_set']});
      if(kind==='vacuum')config.commands=['start_pause','stop','return_home','locate'];
      if(kind==='presence')config.icon_type='entity-picture';
      if(kind==='slider')config.display_mode='slider';
      return config;
    }
    if(kind==='climate'&&renderer==='thermostat')return {...common,type:'thermostat',features:[{type:'climate-hvac-modes',...(Array.isArray(a.hvac_modes)?{hvac_modes:a.hvac_modes}:{})}]};
    if(kind==='camera')return {type:'picture-entity',entity:entry.entity,...(entry.name?{name:entry.name}:{}),camera_view:'auto',show_state:true,show_name:true,tap_action:info};
    if(kind==='media_player')return {...common,type:'media-control'};
    const features=[];
    if(kind==='climate'){
      if(f(1)||f(2))features.push({type:'target-temperature',style:'buttons'});
      if(Array.isArray(a.hvac_modes)&&a.hvac_modes.length)features.push({type:'climate-hvac-modes',hvac_modes:a.hvac_modes,style:a.hvac_modes.length>5?'dropdown':'icons'});
      if(f(8)&&Array.isArray(a.fan_modes)&&a.fan_modes.length)features.push({type:'climate-fan-modes',style:'dropdown'});
      if(f(16)&&Array.isArray(a.preset_modes)&&a.preset_modes.length)features.push({type:'climate-preset-modes',style:'dropdown'});
      if(f(32)&&Array.isArray(a.swing_modes)&&a.swing_modes.length)features.push({type:'climate-swing-modes',style:'dropdown'});
    }
    if(kind==='cover'){
      if(f(1)||f(2)||f(8))features.push({type:'cover-open-close'});
      if(f(4))features.push({type:'cover-position'});
      if(f(128))features.push({type:'cover-tilt-position'});
    }
    if(kind==='light'){
      if(cap.brightness)features.push({type:'light-brightness'});
      if(cap.rgb)features.push({type:'light-color',controls:'hue_saturation'});
      if(cap.kelvin)features.push({type:'light-color-temp'});
      if(f(4)&&Array.isArray(a.effect_list)&&a.effect_list.length)features.push({type:'light-effect'});
    }
    if(kind==='vacuum'){
      const commands=[];
      if(f(8192)||f(4))commands.push('start_pause');
      if(f(8))commands.push('stop');if(f(16))commands.push('return_home');if(f(512))commands.push('locate');
      if(commands.length)features.push({type:'vacuum-commands',commands});
      if(f(32)&&Array.isArray(a.fan_speed_list)&&a.fan_speed_list.length)features.push({type:'vacuum-fan-speed'});
    }
    if(kind==='slider')features.push({type:'numeric-input',style:'slider'});
    const config={...common,type:'tile',tap_action:info,hold_action:info};
    if(entry.icon)config.icon=entry.icon;
    if(features.length)config.features=features;
    return config;
  }
  buildDeviceLaunch(grid,kind,entry,renderer){
    const button=this.el('button','managed-fallback device-launch');button.type='button';button.dataset.span=entry.span || 'normal';
    const glyph=this.el('div','advanced-symbol');glyph.append(this.icon(entry.icon || this.catalog().find(x=>x.type===kind)?.icon || 'mdi:information-outline'));
    const labels=this.el('div','advanced-labels'),name=this.el('div','advanced-name',this.cardName(entry)),status=this.el('div','advanced-state','—');
    labels.append(name,status);button.append(glyph,labels,this.icon('mdi:chevron-right'));grid.append(button);
    this._devicePopupTiles.push({entry,name,status,button});
    button.addEventListener('click',()=>this.openDevicePopup(kind,entry,renderer,button));
  }
  openDevicePopup(kind,entry,renderer,trigger){
    if(this._deviceDialog?.open)return;
    const dlg=this.dialog('device-popup-dialog',this.cardName(entry));this._deviceDialog=dlg;
    const grid=this.el('div','managed-grid');grid.dataset.kind=kind;
    // Keep popup content independent from the persistent dashboard tiles.
    const arrays=['_nativeTiles','_advancedTiles','_extraTiles','_specialTiles'];
    const before=Object.fromEntries(arrays.map(key=>[key,new Set(this[key] || [])]));
    this.buildManaged(grid,kind,{...entry,popup:false,span:'wide'},renderer==='hki'?'accessible':renderer);
    const created=Object.fromEntries(arrays.map(key=>[key,new Set((this[key] || []).filter(t=>!before[key].has(t)))]));
    const details=this.smallAction('Dettagli Home Assistant','mdi:information-outline',()=>{
      dlg.close();this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true}));
    });
    if(kind==='camera'&&!this.cameraSupportsStream(this._hass.states[entry.entity]))details.hidden=true;
    dlg.append(grid,details);dlg.addEventListener('close',()=>{
      for(const key of arrays)this[key]=(this[key] || []).filter(t=>!created[key].has(t));
      if(this._deviceDialog===dlg)this._deviceDialog=null;
      if(trigger.isConnected)trigger.focus();
    },{once:true});
    dlg.showModal();this.refresh();
  }
  refreshDeviceLaunches(){
    for(const t of this._devicePopupTiles || []){
      const e=this._hass.states[t.entry.entity];t.name.textContent=this.cardName(t.entry);
      let label='Non disponibile';
      if(e){try{label=this._hass.formatEntityState(e);}catch{label=this.advancedLabel(e.state);}}
      t.status.textContent=label;t.button.disabled=!e;
    }
  }
  buildManaged(grid,kind,entry,renderer){
    renderer=this.resolveCardRenderer(kind,renderer);
    if(this.accessibleKind(kind)&&renderer==='accessible'){
      this.buildAccessible(grid,kind,entry);return;
    }
    const holder=this.el('div','native-card-host');holder.dataset.span=entry.span || 'normal';grid.append(holder);
    const button=this.el('button','managed-fallback');button.type='button';
    const symbol=this.el('div','advanced-symbol');symbol.append(this.icon(entry.icon || this.catalog().find(x=>x.type===kind)?.icon || 'mdi:information-outline'));
    const labels=this.el('div','advanced-labels'),name=this.el('div','advanced-name',this.cardName(entry)),status=this.el('div','advanced-state','Caricamento…');
    labels.append(name,status);button.append(symbol,labels,this.icon('mdi:chevron-right'));
    button.addEventListener('click',()=>{if(kind==='camera'&&!this.cameraSupportsStream(this._hass?.states[entry.entity]))return;this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true}));});
    holder.append(button);
    const t={entry,kind,renderer,holder,button,name,status,card:null,loading:false,attempted:false,failed:false};
    this._nativeTiles.push(t);
  }
  buildAccessible(grid,kind,entry){
    // Own semantic HTML controls, inheriting HA theme colors and feature flags.
    if(['slider','presence'].includes(kind))this.buildSpecial(grid,kind,entry);
    else if(['climate','cover','light'].includes(kind))this.buildAdvanced(grid,kind,entry);
    else this.buildExtra(grid,kind,entry);
    const card=grid.lastElementChild;
    if(card){card.dataset.renderer='accessible';card.dataset.span=entry.span || 'normal';
      if(card.localName!=='button'){card.setAttribute('role','group');card.setAttribute('aria-label',this.cardName(entry));}}
  }
  async preferredManagedRenderer(t){
    // Optional integrations must never prevent the native card from loading.
    try{
      const type=this.mushroomType(t.kind);
      if(t.renderer==='thermostat')return 'thermostat';
      if(t.renderer==='mushroom'&&type){
        if(!customElements.get(type))await this.loadMushroom();
        return customElements.get(type)?'mushroom':'native';
      }
      if(t.renderer==='bubble'&&await this.loadCommunity('bubble-card','/local/hki-vendor/bubble-card.js'))return 'bubble';
      if(t.kind==='energy'&&t.renderer==='apex'&&await this.loadCommunity('apexcharts-card','/local/hki-vendor/apexcharts-card.js'))return 'apex';
      if(t.renderer==='button'&&await this.loadCommunity('button-card','/local/hki-vendor/button-card.js'))return 'button';
      if(t.renderer==='advanced_camera'&&this.cameraSupportsStream(this._hass.states[t.entry.entity])&&await this.loadCommunity('advanced-camera-card','/local/hki-vendor/advanced-camera-card/advanced-camera-card.js'))return 'advanced_camera';
    }catch{/* Missing, rejected or incompatible optional dependency. */}
    return 'native';
  }
  async mountManaged(t){
    if(t.loading||t.attempted||!this._hass?.states[t.entry.entity])return;
    t.loading=true;t.attempted=true;
    try{
      const renderer=await this.preferredManagedRenderer(t);
      const helpers=typeof window.loadCardHelpers==='function'?await window.loadCardHelpers():null;
      if(!helpers?.createCardElement)throw Error('Helper Lovelace non disponibile');
      const entity=this._hass.states[t.entry.entity];
      let config,card;
      try{
        config=this.managedConfig(t.kind,t.entry,renderer,entity);
        card=await helpers.createCardElement(config);
        if(!card||card.localName==='hui-error-card')throw Error('Card non disponibile');
        card.hass=this._hass;
      }catch(e){
        if(renderer==='native')throw e;
        config=this.managedConfig(t.kind,t.entry,'native',entity);card=await helpers.createCardElement(config);
        if(!card||card.localName==='hui-error-card')throw Error('Card non disponibile');
        card.hass=this._hass;
      }
      if(!this._nativeTiles.includes(t))return;
      t.card=card;t.holder.dataset.renderer=config.type.startsWith('custom:')?renderer:'native';t.holder.replaceChildren(card);
    }catch{t.failed=true;}
    finally{t.loading=false;}
  }
  nativeType(type){
    return ['tile','entity','gauge','sensor','thermostat','light','media-control','weather-forecast'].includes(type)||(/^custom:[a-z0-9][a-z0-9-]{0,62}$/.test(type||'')&&type!=='custom:hki-lab-card');
  }
  async buildNative(grid,entry){
    const holder=this.el('div','native-card-host');holder.dataset.span=entry.span || 'normal';holder.append(this.el('div','empty-note','Caricamento card Lovelace…'));grid.append(holder);
    const t={entry,holder,card:null};this._nativeTiles.push(t);
    try{
      const type=entry.native_type || 'tile';
      if(!this.nativeType(type))throw Error('Tipo card non valido');
      if(typeof window.loadCardHelpers!=='function')throw Error('Helper Lovelace non disponibile');
      const helpers=await window.loadCardHelpers();
      if(typeof helpers?.createCardElement!=='function')throw Error('Creazione card non supportata');
      const config={...(entry.native_options || {}),type,entity:entry.entity};if(entry.name)config.name=entry.name;
      const card=await helpers.createCardElement(config);
      if(!this._nativeTiles.includes(t))return;
      t.card=card;card.hass=this._hass;holder.replaceChildren(card);
    }catch(e){if(this._nativeTiles.includes(t))holder.replaceChildren(this.el('div','demo-missing',e.message || String(e)));}
  }
  refreshNative(){for(const t of this._nativeTiles || []){if(t.card){t.card.hass=this._hass;continue;}if(t.kind){const e=this._hass.states[t.entry.entity],still=t.kind==='camera'&&!this.cameraSupportsStream(e);t.name.textContent=this.cardName(t.entry);t.status.textContent=e?this.advancedLabel(e.state)+(t.failed?(still?' · Anteprima non disponibile':' · Apri controlli'):''):'Non disponibile';t.button.disabled=!e||still;if(e&&!t.attempted)this.mountManaged(t);}}}
  suggestSections(areaId=''){
    const result=[];
    const types=['climate','cover','light','camera','media_player','vacuum','alarm_control_panel','calendar','presence'];
    const area=areaId?this._areas?.find(a=>a.id===areaId):null;
    const all=Object.keys(this._hass.states).filter(id=>this.advancedAvailable(this._hass.states[id])&&(!areaId||area?.entities.includes(id)));
    for(const type of types){
      const ids=all.filter(id=>this.accepts(type,id)).slice(0,6);
      if(!ids.length)continue;
      const def=this.catalog().find(x=>x.type===type);
      result.push({type,title:def.name,icon:def.icon,width:'half',items:ids.map(entity=>({entity}))});
    }
    const ids=all.filter(id=>id.startsWith('switch.')).slice(0,8);
    if(ids.length)result.push({type:'entities',title:'Dispositivi',icon:'mdi:power-plug',columns:4,width:'full',entities:ids});
    return result;
  }
  openSetup(draft,changed){
    const dlg=this.dialog('layout-subeditor','Configurazione guidata');
    let suggestions=[];const list=this.el('div','setup-summary'),selected=new Set();
    const area=this.selectOptions([['','Tutta la casa'],...(this._areas || []).map(a=>[a.id,a.name])],'');
    area.setAttribute('aria-label','Area da configurare');
    const render=()=>{suggestions=this.suggestSections(area.value);selected.clear();list.replaceChildren();
    suggestions.forEach((section,i)=>{
      const label=this.el('label','inline-check'),check=this.el('input');check.type='checkbox';check.checked=true;selected.add(i);
      check.addEventListener('change',()=>check.checked?selected.add(i):selected.delete(i));label.append(check,this.el('span','',section.title+' · '+this.sectionCards(section).length+' entità'));list.append(label);
    });
    };render();area.addEventListener('change',render);
    const add=this.smallAction('Aggiungi selezione','mdi:plus',()=>{for(const i of selected){if(draft.length>=30)break;draft.push(suggestions[i]);}dlg.close();changed();});add.disabled=false;
    dlg.append(this.el('p','hero-sub','Rileva automaticamente dispositivi disponibili. Non sostituisce le sezioni esistenti; le modifiche saranno applicate solo quando salvi.'),area,list,add);dlg.showModal();
  }
  async loadLayout(force=false){
    if(!this._hass || !this.config)return;
    if(this._layoutTask)return this._layoutTask;
    if(this._layoutLoaded&&!force)return;
    const epoch=this._layoutEpoch;
    const task=(async()=>{
      try{
        const data=await this._hass.callWS({type:'hki_lab/layout/get',view:this.layoutKey()});
        if(epoch!==this._layoutEpoch)return;
        this._layoutRevision=data.revision;
        this._areas=Array.isArray(data.areas)?data.areas:[];
        this._quickActions=Array.isArray(data.quick_actions)?data.quick_actions:[];
        this._stillCameras=new Set(Array.isArray(data.still_cameras)?data.still_cameras:[]);
        this._headerSettings=data.header || {};
        this.applyHeaderSettings();
        this._pages=Array.isArray(data.pages)?data.pages:[];
        this._roomEntities=data.room_entities || {};
        this.renderPageLinks();
        if(this.layoutKey()==='demo'){
          this._demoIds=Array.isArray(data.demo_entities)?data.demo_entities.filter(id=>typeof id==='string'):[];
          this.syncDemoBadges();
        }
        this._sharedSections=Array.isArray(data.sections)?data.sections:null;
        this._personal=data.personal || {revision:0,sections:null};
        this._favorites=Array.isArray(data.favorites)?data.favorites:[];
        this._savedSections=Array.isArray(this._personal.sections)?this._personal.sections:this._sharedSections;
        this._layoutError='';
        this.renderSections();this.refresh();
      }catch(e){if(epoch===this._layoutEpoch){this._layoutError='Archivio layout non disponibile: '+(e.message || e);if(this.layoutKey()==='demo'){this.renderSections();this.refresh();}}}
      finally{if(epoch===this._layoutEpoch){this._layoutLoaded=true;this._layoutTask=null;}}
    })();
    this._layoutTask=task;return task;
  }
  applyHeaderSettings(){
    for(const item of this._headerBadges || []){
      const base=(this.config.header_badges || []).find(x=>x.name===item.entry.name);
      if(!base)continue;
      const custom=this._headerSettings?.[base.name];
      item.entry=custom?{...base,details:custom.entities,...(base.kind==='security'&&custom.alarm?{entity:custom.alarm}:{})}:base;
      item.btn.hidden=!!custom?.hidden;
    }
    this.applyHeaderPresentation();
  }
  async openHeaderSettings(){
    if(!this._hass?.user?.is_admin)return;
    this.closeHeaderPanel();await this.loadLayout(true);
    if(this._layoutError)return;
    const dlg=this.dialog('layout-editor','Indicatori superiori'),form=this.el('form'),draft={},original=JSON.parse(JSON.stringify(this._headerSettings||{}));
    const auto=this.smallAction('Configura automaticamente gli indicatori','mdi:auto-fix',()=>this.openHeaderAuto(draft));
    form.append(this.el('p','hero-sub','Rileva automaticamente le entità compatibili oppure configura ciascun indicatore. Le modifiche vengono salvate solo premendo Salva indicatori.'),auto);
    const ids=Object.keys(this._hass.states).filter(id=>/^(light|switch|cover|climate|binary_sensor|input_boolean|input_number|sensor|camera|alarm_control_panel|lock)\./.test(id)).sort();
    for(const item of this._headerBadges){
      const entry=item.entry,old=this._headerSettings?.[entry.name],box=this.el('fieldset');
      box.append(this.el('legend','',entry.name));
      const enabled=this.el('input');enabled.type='checkbox';enabled.checked=!old?.hidden;this.field(box,'Mostra indicatore',enabled);
      const select=this.el('select');select.multiple=true;select.size=5;
      for(const id of [...new Set([...ids,...(entry.details || [])])]){
        const opt=this.el('option','',this.cardName(id));opt.value=id;opt.selected=(entry.details || []).includes(id);select.append(opt);
      }select._hkiSuggested=id=>this.headerSuggested(entry.name,id);this.field(box,'Entità di '+entry.name,select);
      const alarm=this.selectOptions([['','Predefinito'],...[...new Set([...ids.filter(id=>id.startsWith('alarm_control_panel.')),...(old?.alarm?[old.alarm]:[])])].map(id=>[id,this.cardName(id)])],old?.alarm || '');
      if(entry.kind==='security')this.field(box,'Allarme principale',alarm);
      const itemDraft={enabled,select,alarm,security:entry.kind==='security',saved:Object.prototype.hasOwnProperty.call(original,entry.name),dirty:false,entry};
      for(const field of [enabled,select,alarm])field.addEventListener('change',()=>{itemDraft.dirty=true;});
      draft[entry.name]=itemDraft;form.append(box);
    }
    const save=this.el('button','save','Salva indicatori');save.type='submit';const error=this.el('div','editor-error');form.append(error,save);
    form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;try{
      const updates=Object.fromEntries(Object.entries(draft).filter(([,d])=>d.dirty).map(([name,d])=>[name,{hidden:!d.enabled.checked,entities:Array.from(d.select.selectedOptions,x=>x.value),...(d.security&&d.alarm.value?{alarm:d.alarm.value}:{})}]));
      if(!Object.keys(updates).length){dlg.close();return;}
      const header={...original,...updates};
      await this._hass.callWS({type:'hki_lab/settings/header',header,expected:original});this._headerSettings=header;this.applyHeaderSettings();this.refresh();dlg.close();
    }catch(err){error.textContent=err.message || String(err);save.disabled=false;}});
    dlg.append(form);dlg.showModal();
  }
  headerAutoEligible(entry,saved){
    return !saved&&!entry?.details?.length&&!entry?.entity;
  }
  headerProposalDetails(name,proposal,total,alarmCount){
    const details=this.el('details'),ids=proposal.entities||[];
    details.append(this.el('summary','','Visualizza '+ids.length+' entità'));
    const list=this.el('ul');
    for(const id of ids)list.append(this.el('li','',this.cardName(id)+' · '+id));
    details.append(list);
    if(total>ids.length)details.append(this.el('p','header-auto-summary','Limite 200: rilevate '+total+' entità, proposte '+ids.length+'.'));
    if(name==='Sicurezza'){
      if(proposal.alarm)details.append(this.el('p','header-auto-summary','Allarme principale: '+this.cardName(proposal.alarm)));
      else if(alarmCount>1)details.append(this.el('p','header-auto-summary','Più centrali rilevate. Scegli manualmente l’allarme principale.'));
    }
    return details;
  }
  async openHeaderAuto(draft){
    if(!this._hass?.user?.is_admin)return;
    const dlg=this.dialog('setup-wizard','Configurazione automatica indicatori'),body=this.el('div','wizard-body'),status=this.el('p','header-auto-summary','Analisi delle entità…'),error=this.el('p','editor-error');
    status.setAttribute('role','status');error.setAttribute('role','alert');dlg.append(status,body,error);dlg.showModal();
    try{
      const data=await this._hass.callWS({type:'hki_lab/settings/header/suggest'});if(!dlg.open)return;
      const grid=this.el('div','header-auto-grid'),choices=new Map(),footer=this.el('div','editor-footer');
      const apply=this.el('button','save','Applica suggerimenti');apply.type='button';
      const update=()=>{const count=[...choices.values()].filter(x=>x.checked).length;status.textContent=count+' indicatori selezionati. Le associazioni esistenti sono protette, salvo selezione esplicita.';apply.disabled=!count;};
      for(const [name,d] of Object.entries(draft)){
        const candidate=data[name],ids=candidate?.entities||[],row=this.el('div','header-auto-row'),head=this.el('div','preview-entity');
        const protectedEntry=d.saved||d.dirty||!!d.alarm.value||!this.headerAutoEligible(d.entry,false)||d.select.selectedOptions.length>0;
        head.append(this.icon(d.entry.icon||'mdi:information-outline'),this.el('strong','',name));row.append(head);
        const check=this.el('input');check.type='checkbox';check.checked=!!ids.length&&!protectedEntry;check.disabled=!ids.length;
        this.field(row,protectedEntry?'Sostituisci associazioni · '+name:'Configura '+name,check);choices.set(name,check);check.addEventListener('change',update);
        row.append(this.el('p','header-auto-summary',ids.length+' entità suggerite'+(protectedEntry?' · configurazione attuale conservata per impostazione predefinita':'')));
        if(ids.length)row.append(this.headerProposalDetails(name,candidate,candidate.total,candidate.alarm_count));
        if(d.security&&d.alarm.value)row.append(this.el('p','header-auto-summary','Allarme principale già selezionato: verrà mantenuto.'));
        if(!ids.length)row.append(this.el('p','header-auto-summary','Nessuna entità compatibile rilevata.'));
        grid.append(row);
      }
      apply.addEventListener('click',()=>{
        for(const [name,check] of choices){
          if(!check.checked)continue;
          const d=draft[name],proposal=data[name],ids=new Set(proposal.entities);
          for(const id of ids){if(!Array.from(d.select.options).some(o=>o.value===id)){const option=this.el('option','',this.cardName(id));option.value=id;d.select.append(option);}}
          for(const option of d.select.options)option.selected=ids.has(option.value);
          if(d.security&&!d.alarm.value&&proposal.alarm){
            if(!Array.from(d.alarm.options).some(o=>o.value===proposal.alarm)){const option=this.el('option','',this.cardName(proposal.alarm));option.value=proposal.alarm;d.alarm.append(option);}
            d.alarm.value=proposal.alarm;d.alarm.dispatchEvent(new Event('change',{bubbles:true}));
          }
          d.select.dispatchEvent(new Event('change',{bubbles:true}));d.dirty=true;
        }
        dlg.close();
      });
      footer.append(this.smallAction('Annulla','mdi:close',()=>dlg.close()),apply);
      body.append(this.el('p','wizard-note','Il riconoscimento usa dominio e classe del dispositivo. Entità nascoste, disabilitate e di diagnostica/configurazione sono escluse. Nessun dispositivo viene comandato.'),grid,footer);update();
    }catch(e){status.textContent='Rilevamento non riuscito.';error.textContent=e.message||String(e);}
  }
  async openBackup(){
    if(!this._hass.user?.is_admin)return;this.closeHeaderPanel();
    const dlg=this.dialog('layout-subeditor','Backup e ripristino'),error=this.el('div','editor-error'),file=this.el('input');file.type='file';file.accept='.json,application/json';
    file.setAttribute('aria-label','Seleziona backup JSON');
    const download=this.smallAction('Esporta JSON','mdi:download',async()=>{try{
      const data=await this._hass.callWS({type:'hki_lab/backup/get'});
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=this.el('a');a.href=url;a.download='hki-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){error.textContent=e.message || String(e);}});
    const restore=this.smallAction('Importa e sostituisci','mdi:upload',async()=>{if(!file.files?.length)return;if(!confirm('Sostituire pagine, layout e indicatori? Importa solo backup fidati. I programmi importati saranno disattivati.'))return;restore.disabled=true;try{
      if(file.files[0].size>1000000)throw Error('Backup troppo grande');
      const backup=JSON.parse(await file.files[0].text());await this._hass.callWS({type:'hki_lab/backup/restore',backup});dlg.close();location.reload();
    }catch(e){error.textContent=e.message || String(e);restore.disabled=false;}});
    dlg.append(this.el('p','hero-sub','Esporta layout salvati, pagine, indicatori, azioni rapide e programmi avanzati. Non include credenziali, preferenze locali o helper legacy.'),download,file,restore,error);dlg.showModal();
  }
  syncDemoBadges(){
    const mapping={'Climatizzazione':'climate','Tapparelle':'cover','Luci':'light'};
    for(const item of this._headerBadges || []){
      const original=(this.config.header_badges || []).find(x=>x.name===item.entry.name);
      const kind=mapping[item.entry.name];
      if(!original || !kind || this._headerSettings?.[original.name])continue;
      item.entry={...original,details:[...new Set([...(original.details || []),...this.demoCandidates(kind).map(e=>e.entity_id)])]};
    }
  }
  catalog(){
    return [
      {type:'entities',name:'Controlli',icon:'mdi:toggle-switch-outline',description:'Luci, prese e interruttori'},
      {type:'info',name:'Sensori e meteo',icon:'mdi:weather-partly-cloudy',description:'Valori e condizioni attuali'},
      {type:'slider',name:'Slider',icon:'mdi:tune-variant',description:'Valori regolabili'},
      {type:'presence',name:'Presenza',icon:'mdi:account-group-outline',description:'Persone e stato in casa'},
      {type:'climate',name:'Climatizzatore',icon:'mdi:air-conditioner',description:'Temperatura, modalità, ventola e preset'},
      {type:'cover',name:'Tapparelle',icon:'mdi:blinds',description:'Apertura, chiusura, stop e posizione'},
      {type:'light',name:'Luci avanzate',icon:'mdi:lightbulb-on-outline',description:'Luminosità, RGB e temperatura colore'},
      {type:'camera',name:'Telecamere',icon:'mdi:cctv',description:'Anteprima periodica e apertura del video'},
      {type:'media_player',name:'Media Player',icon:'mdi:music',description:'Riproduzione, volume e sorgente'},
      {type:'vacuum',name:'Robot aspirapolvere',icon:'mdi:robot-vacuum',description:'Pulizia, pausa, base e ventola'},
      {type:'alarm_control_panel',name:'Sicurezza avanzata',icon:'mdi:shield-home-outline',description:'Stato e tastierino nativo'},
      {type:'energy',name:'Energia e grafici',icon:'mdi:chart-line',description:'Valore attuale e storico 24 ore'},
      {type:'calendar',name:'Calendario',icon:'mdi:calendar-month-outline',description:'Eventi nei prossimi 7 giorni'},
      {type:'room',name:'Stanze',icon:'mdi:floor-plan',description:'Gruppi di dispositivi e foto locale'},
      {type:'appliance',name:'Elettrodomestici',icon:'mdi:washing-machine',description:'Stato, attributi e dettagli nativi'},
      {type:'native',name:'Card Lovelace',icon:'mdi:cards-outline',description:'Card native o custom già installate'},
      {type:'quick',name:'Azioni rapide',icon:'mdi:flash-outline',description:'Comandi personalizzabili'}
    ];
  }
  sectionCards(section){return section.type==='entities'?(section.entities ||= []):section.type==='quick'?[]:(section.items ||= []);}
  cardName(card){
    const id=typeof card==='string'?card:card.entity;
    return (typeof card==='object' && card.name) || this.config.entities.find(e=>e.entity===id)?.name || this._hass?.states[id]?.attributes?.friendly_name || id;
  }
  mini(label,icon,fn){
    const b=this.el('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.append(this.icon(icon));b.addEventListener('click',fn);return b;
  }
  dialog(cls,title){
    const dlg=this.el('dialog','editor '+cls),head=this.el('div','widget-head');
    const heading=this.el('h2','',title);heading.id='hki-dialog-'+(this._dialogSeq=(this._dialogSeq || 0)+1);dlg.setAttribute('aria-labelledby',heading.id);
    const trigger=this.shadowRoot.activeElement;head.append(heading,this.smallAction('Chiudi','mdi:close',()=>dlg.close()));
    dlg.append(head);dlg.addEventListener('close',()=>{dlg.remove();if(trigger?.isConnected&&!this.shadowRoot.querySelector('dialog[open]'))trigger.focus();},{once:true});this.shadowRoot.append(dlg);return dlg;
  }
  entityDomain(id){return String(id).split('.')[0];}
  domainLabel(id){
    const d=this.entityDomain(id);return ({light:'Luci',switch:'Prese e interruttori',climate:'Clima',cover:'Tapparelle',camera:'Telecamere',binary_sensor:'Sensori binari',sensor:'Sensori',input_boolean:'Interruttori virtuali',input_number:'Valori',media_player:'Multimedia',vacuum:'Robot',person:'Persone',lock:'Serrature',alarm_control_panel:'Allarmi',scene:'Scene',script:'Script',automation:'Automazioni',weather:'Meteo',fan:'Ventole',calendar:'Calendari'})[d]||d;
  }
  entityGlyph(id){return this._hass?.states?.[id]?.attributes?.icon||({light:'mdi:lightbulb-outline',switch:'mdi:power-plug',cover:'mdi:blinds',climate:'mdi:thermometer',camera:'mdi:cctv',sensor:'mdi:gauge',binary_sensor:'mdi:motion-sensor',alarm_control_panel:'mdi:shield-home-outline',lock:'mdi:lock-outline',media_player:'mdi:music',vacuum:'mdi:robot-vacuum',person:'mdi:account-outline'})[this.entityDomain(id)]||'mdi:information-outline';}
  pickerArea(id){
    const a=(this._areas||[]).find(a=>a.entities?.includes(id));if(a)return {id:a.id,name:a.name||a.id};
    const e=this._hass?.entities?.[id],d=e?.device_id&&this._hass?.devices?.[e.device_id],aid=e?.area_id||d?.area_id;
    const name=aid&&this._hass?.areas?.[aid]?.name;return name?{id:aid,name}:{id:'',name:'Senza stanza'};
  }
  pickerText(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('it');}
  pickerRows(ids){return [...new Set(ids)].map(id=>({id,name:this.cardName(id),domain:this.entityDomain(id),area:this.pickerArea(id),state:this._hass?.states?.[id]})).sort((a,b)=>a.area.name.localeCompare(b.area.name,'it')||a.name.localeCompare(b.name,'it')||a.id.localeCompare(b.id));}
  filterPickerRows(rows,{query='',area='*',domain='*',selectedOnly=false,selected=new Set()}={}){
    const words=this.pickerText(query).trim().split(/\s+/).filter(Boolean);
    return rows.filter(r=>(area==='*'||r.area.id===area)&&(domain==='*'||r.domain===domain)&&(!selectedOnly||selected.has(r.id))&&words.every(w=>this.pickerText(r.name+' '+r.id+' '+r.area.name+' '+this.domainLabel(r.id)).includes(w)));
  }
  headerSuggested(name,id){
    const k=this.pickerText(name),d=this.entityDomain(id),cls=this._hass?.states?.[id]?.attributes?.device_class;
    if(k.includes('climat'))return d==='climate';
    if(k.includes('tapparell'))return d==='cover';
    if(k.includes('telecamer'))return d==='camera';
    if(k.includes('porte'))return d==='binary_sensor'&&['door','garage_door'].includes(cls);
    if(k.includes('finestr'))return d==='binary_sensor'&&cls==='window';
    if(k.includes('movimento'))return d==='binary_sensor'&&['motion','occupancy','presence'].includes(cls);
    if(k.includes('luci'))return d==='light';
    if(k.includes('sicurezza'))return ['lock','alarm_control_panel'].includes(d)||d==='binary_sensor'&&['door','window','opening','garage_door','tamper'].includes(cls);
    return k==='dispositivi'&&d==='switch';
  }
  openEntityPicker({title='Seleziona entità',ids=[],selected=[],multiple=false,limit=200,suggested=null,apply}){
    const dlg=this.dialog('layout-subeditor entity-picker',title),rows=this.pickerRows([...ids,...selected]),choice=new Set(selected.filter(Boolean));
    const query=this.el('input','picker-search');query.type='search';query.placeholder='Nome, ID o stanza…';query.setAttribute('aria-label','Cerca entità');
    const areas=[...new Map(rows.map(r=>[r.area.id,r.area.name])).entries()],domains=[...new Set(rows.map(r=>r.domain))].sort();
    const area=this.selectOptions([['*','Tutte le stanze'],...areas],'*'),domain=this.selectOptions([['*','Tutti i tipi'],...domains.map(d=>[d,this.domainLabel(d)])],'*');
    const filters=this.el('div','picker-filters');this.field(filters,'Stanza',area);this.field(filters,'Tipo',domain);
    const tools=this.el('div','picker-tools'),list=this.el('div','picker-list'),status=this.el('p','picker-summary'),error=this.el('div','editor-error');
    status.setAttribute('role','status');error.setAttribute('role','alert');
    const only=this.el('input');only.type='checkbox';if(multiple)this.field(tools,'Solo selezionate',only);
    const rec=this.el('input');rec.type='checkbox';rec.checked=!!suggested;if(suggested)this.field(tools,'Solo consigliate',rec);
    const footer=this.el('div','editor-footer'),save=this.el('button','save','Applica selezione');save.type='button';
    let pageSize=80;
    const visible=()=>this.filterPickerRows(rows,{query:query.value,area:area.value,domain:domain.value,selectedOnly:only.checked,selected:choice}).filter(r=>!suggested||!rec.checked||suggested(r.id)||choice.has(r.id));
    const update=()=>{status.textContent=choice.size+' selezionate · '+visible().length+' risultati';save.disabled=choice.size>limit;};
    const all=this.smallAction('Seleziona risultati','mdi:check-all',()=>{for(const r of visible()){if(choice.size>=limit)break;choice.add(r.id);}render();});
    const clear=this.smallAction(multiple?'Deseleziona tutto':'Nessuna entità','mdi:close',()=>{choice.clear();render();});if(multiple)tools.append(all,clear);else tools.append(clear);
    const render=()=>{
      list.replaceChildren();let group=null;const results=visible();
      for(const row of results.slice(0,pageSize)){
        if(group!==row.area.id){group=row.area.id;list.append(this.el('div','picker-group',row.area.name));}
        const label=this.el('label','picker-row'),input=this.el('input');input.type=multiple?'checkbox':'radio';if(!multiple)input.name='hki-entity-choice';input.checked=choice.has(row.id);
        let state='Non disponibile';if(row.state){try{state=String(this._hass.formatEntityState?.(row.state)??row.state.state);}catch{state=this.advancedLabel(row.state.state);}}
        const info=this.el('span','picker-label');info.append(this.el('strong','',row.name),this.el('small','',row.id+' · '+this.domainLabel(row.id)),this.el('small','',state));
        input.setAttribute('aria-label',row.name+' · '+row.id);
        input.addEventListener('change',()=>{if(!multiple){choice.clear();choice.add(row.id);}else if(input.checked){if(choice.size>=limit){input.checked=false;error.textContent='Limite: '+limit+' entità.';return;}choice.add(row.id);}else choice.delete(row.id);error.textContent='';if(only.checked)render();else update();});
        label.append(input,this.icon(this.entityGlyph(row.id)),info);list.append(label);
      }
      if(!results.length)list.append(this.el('p','empty-note','Nessuna entità corrispondente.'));
      if(results.length>pageSize)list.append(this.smallAction('Mostra altri risultati','mdi:chevron-down',()=>{pageSize+=80;render();}));
      update();
    };
    for(const n of [query,area,domain,only,rec])n.addEventListener(n===query?'input':'change',()=>{pageSize=80;render();});
    save.addEventListener('click',()=>{if(choice.size>limit)return;dlg.close();apply([...choice]);});
    footer.append(this.smallAction('Annulla','mdi:close',()=>dlg.close()),save);
    dlg.append(query,filters,tools,status,list,error,footer);render();dlg.showModal();query.focus();
  }
  attachEntityPicker(parent,node,label){
    const ids=Array.from(node.options,o=>o.value).filter(Boolean);
    if(!ids.length||!ids.every(id=>/^[a-z_]+\.[a-z0-9_]+$/.test(id)))return;
    const summary=this.el('div','picker-summary');
    const refresh=()=>{const chosen=Array.from(node.selectedOptions,o=>o.value).filter(Boolean);summary.textContent=node.multiple?(chosen.length?chosen.length+' selezionate · '+chosen.slice(0,3).map(id=>this.cardName(id)).join(', ')+(chosen.length>3?'…':''):'Nessuna selezione'):'';};
    const button=this.smallAction(node.multiple?'Scegli entità':'Cerca e scegli','mdi:magnify',()=>this.openEntityPicker({title:label,ids,selected:Array.from(node.selectedOptions,o=>o.value).filter(Boolean),multiple:node.multiple,limit:node.multiple?200:1,suggested:node._hkiSuggested,apply:values=>{const selected=new Set(values);if(node.multiple){for(const opt of node.options)opt.selected=selected.has(opt.value);}else node.value=values[0]||'';node.dispatchEvent(new Event('change',{bubbles:true}));refresh();}}));
    button.setAttribute('aria-label',(node.multiple?'Scegli entità · ':'Cerca e scegli · ')+label);
    if(node.multiple)node.hidden=true;
    node.addEventListener('change',refresh);parent.append(button);if(node.multiple)parent.append(summary);refresh();
  }
  iconChoices(){
    return 'home home-outline home-assistant lightbulb lightbulb-outline lightbulb-group-outline led-strip-variant lamp floor-lamp ceiling-light wall-sconce chandelier spotlight power-plug power flash flash-outline thermometer air-conditioner snowflake fire fan radiator water water-percent water-boiler solar-power solar-panel battery gauge chart-line chart-bar cctv camera door door-open door-closed window-closed window-open blinds curtains garage garage-open lock lock-open shield-home-outline shield-check motion-sensor account account-group bell-outline star-outline sofa bed bed-double desk television music speaker robot-vacuum vacuum washing-machine dishwasher fridge stove coffee toilet shower bathtub flower tree garden car bicycle garage-variant floor-plan stairs calendar-clock clock-outline weather-sunny weather-partly-cloudy weather-night weather-rainy wifi router-wireless server information-outline cog-outline magnify view-dashboard-outline dots-horizontal toggle-switch-outline palette-outline check-circle-outline alert-outline'.split(' ').map(x=>'mdi:'+x);
  }
  openIconPicker(node){
    const dlg=this.dialog('layout-subeditor','Scegli icona MDI'),search=this.el('input','picker-search'),grid=this.el('div','icon-picker-grid');
    search.type='search';search.placeholder='Cerca (es. light, home, camera)…';search.setAttribute('aria-label','Cerca icona MDI');
    const preview=this.el('div','picker-tools'),manual=this.el('input');manual.value=node.value;manual.placeholder='mdi:...';manual.setAttribute('aria-label','Codice icona MDI');
    const glyph=this.icon(node.value||'mdi:help-circle-outline');preview.append(glyph,manual);
    manual.addEventListener('input',()=>glyph.setAttribute('icon',/^mdi:[a-z0-9-]+$/.test(manual.value)?manual.value:'mdi:help-circle-outline'));
    const choose=v=>{node.value=v;node.dispatchEvent(new Event('change',{bubbles:true}));dlg.close();};
    const render=()=>{grid.replaceChildren();const q=this.pickerText(search.value).trim();for(const id of this.iconChoices().filter(id=>id.includes(q))){const b=this.el('button');b.type='button';b.setAttribute('aria-label',id);b.append(this.icon(id),this.el('span','',id.slice(4)));b.addEventListener('click',()=>choose(id));grid.append(b);}if(!grid.children.length)grid.append(this.el('p','empty-note','Nessun risultato nel catalogo rapido. Puoi digitare un codice MDI.'));};
    search.addEventListener('input',render);const apply=this.smallAction('Usa codice','mdi:check',()=>{if(manual.value&&!/^mdi:[a-z0-9-]+$/.test(manual.value)){manual.setCustomValidity('Usa un codice mdi: valido');manual.reportValidity();manual.setCustomValidity('');return;}choose(manual.value);});
    dlg.append(search,grid,preview,apply);render();dlg.showModal();search.focus();
  }
  field(parent,label,node){
    const wrap=this.el('label'),text=this.el('span','',label);
    text.id='hki-field-'+(this._fieldSeq=(this._fieldSeq || 0)+1);node.setAttribute('aria-labelledby',text.id);
    wrap.append(text,node);parent.append(wrap);
    if(node.localName==='select')this.attachEntityPicker(parent,node,label);
    if(node.localName==='input'&&label==='Icona MDI')parent.append(this.smallAction('Cerca icona','mdi:palette-outline',()=>this.openIconPicker(node)));
    return node;
  }
  selectOptions(items,selected){
    const select=this.el('select');
    for(const [id,label] of items){const opt=this.el('option','',label);opt.value=id;select.append(opt);}
    select.value=selected || '';return select;
  }
  dragHandle(arr,index,node,changed,scope){
    const handle=this.el('span','layout-handle');handle.draggable=true;handle.title='Trascina per riordinare';handle.append(this.icon('mdi:drag'));
    handle.addEventListener('dragstart',e=>{this._layoutDrag={arr,index,scope};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','hki-layout');});
    handle.addEventListener('dragend',()=>{this._layoutDrag=null;node.classList.remove('layout-drop');});
    node.addEventListener('dragover',e=>{if(this._layoutDrag?.arr!==arr || this._layoutDrag.scope!==scope)return;e.preventDefault();e.stopPropagation();node.classList.add('layout-drop');});
    node.addEventListener('dragleave',()=>node.classList.remove('layout-drop'));
    node.addEventListener('drop',e=>{node.classList.remove('layout-drop');if(this._layoutDrag?.arr!==arr||this._layoutDrag.scope!==scope)return;e.preventDefault();e.stopPropagation();const from=this._layoutDrag.index;this._layoutDrag=null;if(from!==index){const [item]=arr.splice(from,1);arr.splice(index,0,item);changed();}});
    return handle;
  }
  previewConfig(section,entry){
    const entity=typeof entry==='string'?entry:entry.entity;
    const item=typeof entry==='string'?{entity}:entry;
    const state=this._hass?.states[entity];
    if(!state)return null;
    const selected=this.resolveCardRenderer(section.type,item.renderer || section.renderer || 'auto');
    // Native read-only visual preview; no execution of arbitrary custom card templates or camera streams.
    if(item.popup||section.type==='native'||section.type==='camera'||section.type==='energy')return {type:'tile',entity,...(item.name?{name:item.name}:{}),tap_action:{action:'none'},icon_tap_action:{action:'none'}};
    if(this.managedKind(section.type)){
      const style=selected==='thermostat'?'thermostat':selected==='button'&&customElements.get('button-card')?'button':selected==='bubble'&&customElements.get('bubble-card')?'bubble':selected==='mushroom'&&customElements.get(this.mushroomType(section.type))?'mushroom':'native';
      return this.managedConfig(section.type,item,style,state);
    }
    return {type:'tile',entity,...(item.name?{name:item.name}:{}),...(item.icon?{icon:item.icon}:{}),tap_action:{action:'none'},icon_tap_action:{action:'none'}};
  }
  async mountStudioPreview(holder,section,entry,epoch){
    try{
      const config=this.previewConfig(section,entry);if(!config)return;
      const helpers=typeof window.loadCardHelpers==='function'?await window.loadCardHelpers():null;
      if(!helpers?.createCardElement)return;
      const card=await helpers.createCardElement(config);
      if(!card||card.localName==='hui-error-card'||this._previewEpoch!==epoch)return;
      // Studio is a visual preview, not a second live device control surface.
      // Keep the surrounding edit/reorder controls interactive.
      card.inert=true;
      card.style.pointerEvents='none';
      card.setAttribute('aria-hidden','true');
      card.hass=this._hass;holder.replaceChildren(card);
    }catch{}
  }
  layoutHistory(initial){
    const snapshots=[JSON.stringify(initial)];let cursor=0;
    return {
      record(value){const next=JSON.stringify(value);if(next===snapshots[cursor])return;snapshots.splice(cursor+1);snapshots.push(next);if(snapshots.length>51)snapshots.shift();cursor=snapshots.length-1;},
      canUndo(){return cursor>0;},canRedo(){return cursor<snapshots.length-1;},
      undo(){if(cursor>0)cursor--;return JSON.parse(snapshots[cursor]);},
      redo(){if(cursor<snapshots.length-1)cursor++;return JSON.parse(snapshots[cursor]);}
    };
  }
  canDuplicate(draft,section,card=false){
    const count=draft.reduce((sum,s)=>sum+(s.type==='quick'?0:(s.type==='entities'?(s.entities||[]):(s.items||[])).length),0);
    const cards=section.type==='entities'?(section.entities||[]):(section.items||[]);
    return card?cards.length<40&&count<160:section.type!=='quick'&&draft.length<30&&count+cards.length<=160;
  }
  renderLayoutPreview(root,draft,changed,visual=false){
    const epoch=this._previewEpoch=(this._previewEpoch || 0)+1;
    root.replaceChildren();
    for(const section of draft.filter(s=>!s.hidden)){
      const cell=this.el('div','layout-preview-cell');cell.dataset.width=section.width || 'full';
      const sectionHead=this.el('div','studio-section-head');const width=this.selectOptions([['full','100%'],['two-thirds','67%'],['half','50%'],['third','33%']],section.width || 'full');width.setAttribute('aria-label','Larghezza '+(section.title || 'sezione'));width.addEventListener('change',()=>{section.width=width.value;changed();});
      sectionHead.append(this.dragHandle(draft,draft.indexOf(section),cell,changed,'section'),this.el('strong','',section.title || 'Sezione'),width,this.mini('Modifica sezione','mdi:pencil-outline',()=>this.editSection(section,changed)));cell.append(sectionHead);
      if(!visual||section.type==='quick'||section.popup){cell.append(this.el('small','',section.popup?'Apertura in popup':section.type==='quick'?'Azioni rapide':this.sectionCards(section).map(c=>this.cardName(c)).join(' · ') || 'Vuota'));root.append(cell);continue;}
      const grid=this.el('div','studio-card-grid');const cards=this.sectionCards(section);
      for(const [index,entry] of cards.entries()){
        const shell=this.el('div','studio-card');shell.dataset.span=entry.span || 'normal';
        const head=this.el('div','studio-card-head');
        head.append(this.dragHandle(cards,index,shell,changed,'card'),this.el('span','',this.cardName(entry)));
        if(section.type==='native'||this.managedKind(section.type))head.append(this.mini(entry.span==='wide'?'Larghezza normale':'Allarga card',entry.span==='wide'?'mdi:arrow-collapse-horizontal':'mdi:arrow-expand-horizontal',()=>{if(typeof entry==='object'){entry.span=entry.span==='wide'?'normal':'wide';changed();}}));
        head.append(this.mini('Modifica card','mdi:pencil-outline',()=>this.editLayoutCard(section,index,changed)));
        const body=this.el('div','studio-card-body');body.inert=true;body.append(this.el('span','extra-note',this.cardName(entry)));
        shell.append(head,body);grid.append(shell);this.mountStudioPreview(body,section,entry,epoch);
      }
      if(!cards.length)grid.append(this.el('small','','Sezione vuota'));
      cell.append(grid);root.append(cell);
    }
    if(!root.children.length)root.append(this.el('small','','Nessuna sezione visibile'));
  }
  async openLayoutEditor(personal=false){
    if(!this._hass || (!personal&&!this._hass.user?.is_admin) || this._layoutDialog?.open)return;
    this.closeHeaderPanel();
    await this.loadLayout(true);
    if(this._layoutDialog?.open)return;
    const dlg=this.dialog('layout-editor',(personal?'Layout personale · ':'Dashboard condivisa · ')+this.pageName());this._layoutDialog=dlg;
    const source=(personal?this._personal?.sections:null) ?? this._sharedSections ?? this.defaultSections();
    let draft=JSON.parse(JSON.stringify(source));
    const restricted=personal&&!this._hass.user?.is_admin;
    if(restricted)draft=draft.filter(s=>s.type!=='native');
    const revision=personal?(this._personal?.revision || 0):this._layoutRevision;
    const history=this.layoutHistory(draft),initial=JSON.stringify(draft);
    const toolbar=this.el('div','layout-toolbar'),list=this.el('div','layout-list'),error=this.el('div','editor-error'),preview=this.el('div','layout-preview');
    error.setAttribute('role','alert');error.textContent=this._layoutError || '';
    preview.classList.add('studio-preview');let visual=true;const devices=this.selectOptions([['desktop','Desktop'],['tablet','Tablet'],['phone','Smartphone']],'desktop');devices.setAttribute('aria-label','Dimensione anteprima');devices.addEventListener('change',()=>preview.dataset.device=devices.value);
    const footer=this.el('div','editor-footer'),save=this.el('button','save','Salva dashboard');save.type='button';save.disabled=!!this._layoutError;
    const undo=this.smallAction('Annulla modifica','mdi:undo',()=>{draft=history.undo();render(false);}),redo=this.smallAction('Ripeti modifica','mdi:redo',()=>{draft=history.redo();render(false);}),status=this.el('span','studio-history-status');
    const reorder=(arr,i,d)=>{[arr[i],arr[i+d]]=[arr[i+d],arr[i]];render();};
    const render=(record=true)=>{
      if(record)history.record(draft);undo.disabled=!history.canUndo();redo.disabled=!history.canRedo();status.textContent=JSON.stringify(draft)===initial?'Nessuna modifica':'Modifiche non salvate';
      list.replaceChildren();this.renderLayoutPreview(preview,draft,render,visual);
      draft.forEach((section,i)=>{
        const kind=this.catalog().find(x=>x.type===section.type),row=this.el('div','layout-section'),head=this.el('div','layout-heading');
        head.append(this.dragHandle(draft,i,row,render,'section'),this.icon(section.icon || kind?.icon || 'mdi:view-dashboard'),this.el('strong','',section.title || kind?.name || 'Sezione'));
        const buttons=this.el('div','layout-controls');
        const up=this.mini('Sposta su','mdi:chevron-up',()=>reorder(draft,i,-1));up.disabled=i===0;
        const down=this.mini('Sposta giù','mdi:chevron-down',()=>reorder(draft,i,1));down.disabled=i===draft.length-1;
        buttons.append(up,down,this.mini(section.hidden?'Mostra':'Nascondi',section.hidden?'mdi:eye-off-outline':'mdi:eye-outline',()=>{section.hidden=!section.hidden;render();}),this.mini('Modifica sezione','mdi:pencil-outline',()=>this.editSection(section,render)),this.mini('Elimina sezione','mdi:delete-outline',()=>{if(confirm('Eliminare questa sezione?')){draft.splice(i,1);render();}}));
        const duplicate=this.mini('Duplica sezione','mdi:content-copy',()=>{const copy=JSON.parse(JSON.stringify(section));copy.title=(copy.title+' · copia').slice(0,80);draft.splice(i+1,0,copy);render();});duplicate.disabled=!this.canDuplicate(draft,section);buttons.append(duplicate);
        head.append(buttons);row.append(head);
        const cards=this.sectionCards(section);
        row.append(this.el('div','layout-description',(kind?.name || section.type)+' · '+({full:'Intera',half:'Metà',third:'Un terzo','two-thirds':'Due terzi'}[section.width || 'full'])+(section.hidden?' · Nascosta':'')+(this.managedKind(section.type)?' · '+({auto:'Automatico',native:'Nativa',bubble:'Bubble',apex:'ApexCharts',thermostat:'Termostato',hki:'HKI dettagliata'}[section.renderer || 'auto'] || 'Automatico'):'')+(section.type==='quick'?'':' · '+cards.length+' card')));
        const cardList=this.el('div','layout-card-list');
        cards.forEach((card,ci)=>{
          const item=this.el('div','layout-card-row');item.append(this.dragHandle(cards,ci,item,render,'card'),this.icon((typeof card==='object' && card.icon)||'mdi:card-outline'),this.el('span','',this.cardName(card)));
          const controls=this.el('div','layout-controls');
          const a=this.mini('Sposta card su','mdi:chevron-up',()=>reorder(cards,ci,-1));a.disabled=ci===0;
          const b=this.mini('Sposta card giù','mdi:chevron-down',()=>reorder(cards,ci,1));b.disabled=ci===cards.length-1;
          const compatible=draft.map((s,di)=>({s,di})).filter(x=>x.di!==i&&x.s.type===section.type&&this.sectionCards(x.s).length<40);
          if(compatible.length)controls.append(this.mini('Sposta in altra sezione','mdi:folder-move-outline',()=>{const sub=this.dialog('layout-subeditor','Sposta card');for(const {s} of compatible)sub.append(this.smallAction(s.title,'mdi:arrow-right',()=>{this.sectionCards(s).push(cards.splice(ci,1)[0]);sub.close();render();}));sub.showModal();}));
          controls.append(a,b,this.mini('Modifica card','mdi:pencil-outline',()=>this.editLayoutCard(section,ci,render)),this.mini('Elimina card','mdi:delete-outline',()=>{cards.splice(ci,1);render();}));
          const duplicate=this.mini('Duplica card','mdi:content-copy',()=>{cards.splice(ci+1,0,JSON.parse(JSON.stringify(card)));render();});duplicate.disabled=!this.canDuplicate(draft,section,true);controls.append(duplicate);
          item.append(controls);cardList.append(item);
        });
        row.append(cardList);
        if(section.type!=='quick'){row.append(this.smallAction('Aggiungi card','mdi:plus',()=>this.editLayoutCard(section,-1,render)));const remaining=Math.min(40-cards.length,160-draft.reduce((n,s)=>n+this.sectionCards(s).length,0));const batch=this.smallAction('Aggiungi più card','mdi:playlist-plus',()=>this.addCardsBatch(section,remaining,render));batch.disabled=remaining<=0;row.append(batch);}
        list.append(row);
      });
      if(!draft.length)list.append(this.el('p','empty-note','Nessuna sezione. Aggiungine una dal catalogo.'));
    };
    toolbar.append(this.smallAction('Aggiungi sezione','mdi:plus',()=>this.openCatalog(draft,render)),this.smallAction('Configurazione guidata','mdi:auto-fix',()=>this.openSetup(draft,render)),this.smallAction('Ripristina','mdi:restore',()=>{if(confirm('Ripristinare il layout predefinito?')){draft=this.defaultSections();if(restricted)draft=draft.filter(s=>s.type!=='native');render();}}));
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');toolbar.append(undo,redo,status);
    if(personal)toolbar.append(this.smallAction('Usa layout condiviso','mdi:account-group-outline',async()=>{if(!confirm('Eliminare il layout personale di questa pagina?'))return;try{await this._hass.callWS({type:'hki_lab/personal/manage',operation:'reset',view:this.layoutKey(),revision});dlg.close();await this.loadLayout(true);}catch(e){error.textContent=e.message || String(e);}}));
    save.addEventListener('click',async ()=>{
      save.disabled=true;error.textContent='';
      try{
        if(personal)await this._hass.callWS({type:'hki_lab/personal/manage',operation:'save',view:this.layoutKey(),revision,sections:draft});
        else await this._hass.callWS({type:'hki_lab/layout/save',view:this.layoutKey(),revision,sections:draft});
        dlg.close();await this.loadLayout(true);
      }catch(e){error.textContent=e.message || String(e);save.disabled=false;}
    });
    footer.append(this.smallAction('Annulla','mdi:close',()=>dlg.close()),save);
    const mode=this.selectOptions([['visual','Anteprima visuale'],['schema','Schema leggero']],'visual');mode.setAttribute('aria-label','Tipo anteprima');mode.addEventListener('change',()=>{visual=mode.value==='visual';this.renderLayoutPreview(preview,draft,render,visual);});
    const canvas=this.el('div','studio-canvas'),tools=this.el('div','studio-toolbar');tools.append(devices,mode);
    canvas.append(tools,this.el('p','extra-note','Anteprima non interattiva · telecamere, grafici e custom generiche rappresentati con Tile'),preview);
    const workspace=this.el('div','studio-workspace');workspace.append(canvas,list);
    dlg.append(this.el('p','hero-sub',personal?'Le modifiche riguardano solo il tuo account e si sincronizzano tra dispositivi.':'Modifica il layout condiviso. I layout personali restano indipendenti.'),toolbar,workspace,error,footer);
    dlg.addEventListener('close',()=>{this._previewEpoch++;this._layoutDialog=null;this._profileBtn.focus();},{once:true});render();dlg.showModal();
  }
  openCatalog(draft,changed){
    const dlg=this.dialog('layout-subeditor','Catalogo sezioni'),grid=this.el('div','catalog'),search=this.el('input','catalog-search');search.type='search';search.placeholder='Cerca una card…';search.setAttribute('aria-label','Cerca una card');
    for(const type of this.catalog()){
      if(type.type==='native'&&!this._hass?.user?.is_admin)continue;
      const btn=this.el('button','catalog-card');btn.type='button';btn.disabled=type.type==='quick'&&draft.some(s=>s.type==='quick');
      btn.dataset.search=(type.name+' '+type.description).toLocaleLowerCase('it');
      btn.append(this.icon(type.icon),this.el('strong','',type.name),this.el('small','',type.description));
      btn.addEventListener('click',()=>{if(draft.length>=30)return;const section={type:type.type,title:type.name,icon:type.icon,width:'half'};if(type.type==='entities')Object.assign(section,{entities:[],columns:3});else if(type.type!=='quick')section.items=[];draft.push(section);dlg.close();changed();});grid.append(btn);
    }
    search.addEventListener('input',()=>{const q=search.value.toLocaleLowerCase('it').trim();for(const btn of grid.children)btn.hidden=!btn.dataset.search.includes(q);});
    dlg.append(search,grid);dlg.showModal();
  }
  editSection(section,changed){
    const dlg=this.dialog('layout-subeditor','Modifica sezione'),form=this.el('form');
    const title=this.el('input');title.required=true;title.maxLength=80;title.value=section.title || '';this.field(form,'Titolo',title);
    const icon=this.el('input');icon.value=section.icon || '';icon.placeholder='mdi:home';icon.maxLength=80;this.field(form,'Icona MDI',icon);
    const width=this.selectOptions([['full','Intera'],['half','Metà'],['third','Un terzo'],['two-thirds','Due terzi']],section.width || 'full');this.field(form,'Larghezza',width);
    const cols=this.el('input');cols.type='number';cols.min='1';cols.max='6';cols.value=section.columns || 4;if(section.type==='entities')this.field(form,'Colonne',cols);
    const popup=this.el('input');popup.type='checkbox';popup.checked=!!section.popup;if(section.type!=='quick')this.field(form,'Apri controlli in popup',popup);
    const renderers=this.managedRenderers(section.type);const renderer=this.selectOptions(renderers,section.renderer || 'auto');if(renderers.length)this.field(form,'Stile dei controlli',renderer);
    const save=this.el('button','save','Applica');save.type='submit';form.append(save);
    form.addEventListener('submit',e=>{e.preventDefault();section.title=title.value.trim();section.icon=icon.value.trim();section.width=width.value;if(section.type==='entities')section.columns=Number(cols.value);if(renderers.length)section.renderer=renderer.value;if(section.type!=='quick')section.popup=popup.checked;dlg.close();changed();});
    dlg.append(form);dlg.showModal();
  }
  addCardsBatch(section,remaining,changed){
    if(remaining<=0)return;const cards=this.sectionCards(section),existing=new Set(cards.map(c=>typeof c==='string'?c:c.entity));
    const ids=Object.keys(this._hass.states).filter(id=>this.accepts(section.type,id)&&!existing.has(id));
    this.openEntityPicker({title:'Aggiungi più card · '+section.title,ids,multiple:true,limit:remaining,apply:values=>{for(const id of values.slice(0,remaining)){if(!this.accepts(section.type,id)||existing.has(id))continue;cards.push({entity:id,...(section.type==='native'?{native_type:'tile'}:{})});existing.add(id);}changed();}});
  }
  editLayoutCard(section,index,changed){
    const cards=this.sectionCards(section),old=index>=0?cards[index]:null;
    const oldId=typeof old==='string'?old:old?.entity;
    const base=typeof old==='string'?(this.config.entities.find(e=>e.entity===old)||{entity:old}):old || {};
    const dlg=this.dialog('layout-subeditor',index<0?'Aggiungi card':'Modifica card'),form=this.el('form');
    const ids=Object.keys(this._hass.states).filter(id=>this.accepts(section.type,id)).sort((a,b)=>this.cardName(a).localeCompare(this.cardName(b),'it'));
    if(oldId&&!ids.includes(oldId)&&this.accepts(section.type,oldId))ids.unshift(oldId);
    const entity=this.selectOptions([['','Seleziona entità'],...ids.map(id=>[id,this.cardName(id)+' · '+id])],oldId);entity.required=true;this.field(form,'Entità',entity);
    const name=this.el('input');name.maxLength=80;name.value=base.name || '';name.placeholder='Automatico';this.field(form,'Nome personalizzato',name);
    const icon=this.el('input');icon.maxLength=80;icon.value=base.icon || '';icon.placeholder='mdi:lightbulb';this.field(form,'Icona MDI',icon);
    const advanced=this.el('details','advanced-options');advanced.append(this.el('summary','','Opzioni avanzate'));if(section.type==='native')advanced.open=true;
    const nativeType=this.el('input');nativeType.value=base.native_type || 'tile';nativeType.placeholder='tile, gauge, custom:...';nativeType.maxLength=80;if(section.type==='native')this.field(advanced,'Tipo Lovelace (già installato)',nativeType);
    const extra=this.el('textarea');extra.value=JSON.stringify(base.native_options || {},null,2);if(section.type==='native')this.field(advanced,'Opzioni Lovelace (JSON)',extra);
    const span=this.selectOptions([['normal','Normale'],['wide','Intera sezione']],base.span || 'normal');if(section.type==='native'||this.managedKind(section.type))this.field(advanced,'Larghezza card',span);
    const providers=this.managedRenderers(section.type);const provider=this.selectOptions([['','Eredita dalla sezione'],...providers],base.renderer || '');if(providers.length)this.field(form,'Stile di questa card',provider);
    const popup=this.el('input');popup.type='checkbox';popup.checked=!!base.popup;if(providers.length)this.field(advanced,'Apri questa card in popup',popup);
    const picture=this.el('input');picture.value=base.picture || '';picture.placeholder='/local/stanza.jpg';picture.maxLength=160;if(section.type==='room')this.field(advanced,'Foto locale facoltativa',picture);
    const tone=this.selectOptions([['','Tema'],['light','Luci'],['comfort','Comfort'],['security','Sicurezza'],['opening','Aperture']],base.tone);if(section.type==='entities')this.field(advanced,'Colore stato attivo',tone);if(advanced.children.length>1)form.append(advanced);
    if(!ids.length)form.append(this.el('p','empty-note','Nessuna entità compatibile. Creane una in Home Assistant.'));
    const save=this.el('button','save','Applica');save.type='submit';save.disabled=!ids.length;form.append(save);
    form.addEventListener('submit',e=>{e.preventDefault();if(!this.accepts(section.type,entity.value))return;const item={...(entity.value===oldId?base:{}),entity:entity.value};if(name.value.trim())item.name=name.value.trim();else delete item.name;if(icon.value.trim())item.icon=icon.value.trim();else delete item.icon;if(section.type==='entities'){if(tone.value)item.tone=tone.value;else delete item.tone;}if(section.type==='native'){const type=nativeType.value.trim();if(!this.nativeType(type)){nativeType.setCustomValidity('Tipo Lovelace non valido');nativeType.reportValidity();nativeType.setCustomValidity('');return;}item.native_type=type;try{const options=JSON.parse(extra.value || '{}');if(!options||Array.isArray(options)||typeof options!=='object'||JSON.stringify(options).length>12000)throw Error();item.native_options=options;}catch{extra.setCustomValidity('Oggetto JSON non valido o troppo grande');extra.reportValidity();extra.setCustomValidity('');return;}}if(section.type==='native'||this.managedKind(section.type))item.span=span.value;if(providers.length){if(provider.value)item.renderer=provider.value;else delete item.renderer;if(popup.checked)item.popup=true;else delete item.popup;}if(section.type==='room'){const path=picture.value.trim();if(path){if(!/^\/local\/[a-zA-Z0-9_./ -]+$/.test(path)||path.includes('..')){picture.setCustomValidity('Usa un percorso /local/ valido');picture.reportValidity();picture.setCustomValidity('');return;}item.picture=path;}else delete item.picture;}if(index<0)cards.push(item);else cards[index]=item;dlg.close();changed();});
    dlg.append(form);dlg.showModal();
  }
  smallAction(label,glyph,callback){
    const btn=this.el('button','small-action');
    btn.type='button';
    btn.append(this.icon(glyph),this.el('span','',label));
    btn.addEventListener('click',callback);
    return btn;
  }
  quickServices(id){
    const domain=id.split('.')[0];
    return ({light:[['turn_on','Accendi'],['turn_off','Spegni'],['brightness','Luminosità %']],switch:[['turn_on','Accendi'],['turn_off','Spegni']],input_boolean:[['turn_on','Accendi'],['turn_off','Spegni']],climate:[['temperature','Temperatura']],cover:[['position','Posizione %']],scene:[['turn_on','Attiva scena']],script:[['turn_on','Avvia script']],automation:[['trigger','Avvia automazione']]})[domain] || [];
  }
  quickActionRow(action){
    const wrapper=this.el('div','quick-action-wrapper'),row=this.el('div','quick-row'),run=this.el('button','quick'),feedback=this.el('div','quick-feedback');feedback.setAttribute('role','status');run.type='button';
    run.append(this.icon(action.icon || 'mdi:flash-outline'),this.el('span','',action.name));run.title=action.steps.length+' comandi';
    run.addEventListener('click',async()=>{
      if(run.disabled)return;
      if(action.confirm && !confirm('Eseguire '+action.name+'?'))return;
      run.disabled=true;row.classList.add('is-running');feedback.textContent='Esecuzione…';feedback.dataset.error='false';
      let completed=0;
      try{
        for(const step of action.steps){
          const entity=this._hass.states[step.entity];
          const domain=step.entity.split('.')[0],data={entity_id:step.entity};let service=step.action;
          if(!entity||entity.state==='unavailable'||(entity.state==='unknown'&&domain!=='scene'))throw Error('Entità non disponibile: '+step.entity);
          if(service==='brightness'){service='turn_on';data.brightness_pct=step.value;}
          if(service==='position'){service='set_cover_position';data.position=step.value;}
          if(service==='temperature'){service='set_temperature';if(step.value<(entity.attributes.min_temp??-100)||step.value>(entity.attributes.max_temp??150))throw Error('Temperatura fuori dai limiti');data.temperature=step.value;}
          if(domain==='automation')data.skip_condition=false;
          await this._hass.callService(domain,service,data);completed++;
        }
        feedback.textContent=completed+' comandi inviati';
      }catch(e){feedback.dataset.error='true';feedback.textContent=completed+'/'+action.steps.length+' comandi inviati. '+(e.message || String(e));}
      finally{run.disabled=false;row.classList.remove('is-running');}
    });
    row.append(run);
    if(this._hass.user?.is_admin)row.append(this.smallAction('Modifica','mdi:pencil-outline',()=>this.editQuickAction(action)));
    wrapper.append(row,feedback);return wrapper;
  }
  editQuickAction(old){
    if(!this._hass.user?.is_admin)return;
    const dlg=this.dialog('layout-editor',old?'Modifica azione':'Nuova azione rapida'),form=this.el('form'),steps=this.el('div','layout-list'),error=this.el('div','editor-error');
    const name=this.el('input');name.required=true;name.maxLength=80;name.value=old?.name || '';this.field(form,'Nome',name);
    const icon=this.el('input');icon.value=old?.icon || 'mdi:flash-outline';icon.maxLength=80;this.field(form,'Icona MDI',icon);
    const confirmation=this.el('input');confirmation.type='checkbox';confirmation.checked=old?.confirm ?? true;this.field(form,'Chiedi conferma prima di eseguire',confirmation);
    const rows=[];
    const ids=Object.keys(this._hass.states).filter(id=>this.quickServices(id).length).sort((a,b)=>this.cardName(a).localeCompare(this.cardName(b),'it'));
    const add=(step={})=>{
      if(rows.length>=12)return;
      const row=this.el('div','layout-section'),entity=this.selectOptions([['','Seleziona dispositivo'],...[...new Set([...ids,...(step.entity?[step.entity]:[])])].map(id=>[id,this.cardName(id)])],step.entity || '');
      entity.required=true;this.field(row,'Dispositivo / scena / script',entity);
      const action=this.el('select');this.field(row,'Azione',action);
      const value=this.el('input');value.type='number';value.step='any';value.value=step.value??'';const valueLabel=this.el('label');valueLabel.append(this.el('span','','Valore'),value);row.append(valueLabel);
      const updateValue=()=>{const numeric=['brightness','temperature','position'].includes(action.value);valueLabel.hidden=!numeric;value.required=numeric;};
      const actions=()=>{action.replaceChildren();for(const [id,label] of this.quickServices(entity.value)){const opt=this.el('option','',label);opt.value=id;action.append(opt);}updateValue();};
      entity.addEventListener('change',actions);action.addEventListener('change',updateValue);actions();if(step.action)action.value=step.action;updateValue();
      const entry={row,entity,action,value};rows.push(entry);row.append(this.smallAction('Rimuovi comando','mdi:delete-outline',()=>{rows.splice(rows.indexOf(entry),1);row.remove();}));steps.append(row);
    };
    (old?.steps || [{}]).forEach(add);
    const save=this.el('button','save','Salva azione');save.type='submit';
    const footer=this.el('div','editor-footer');
    const mutate=async(data)=>{const response=await this._hass.callWS({type:'hki_lab/quick/manage',...data});this._quickActions=response.actions;this._widgetSnapshot=null;this.refreshWidgets();};
    if(old)footer.append(this.smallAction('Elimina','mdi:delete-outline',async()=>{if(confirm('Eliminare questa azione?'))try{await mutate({operation:'delete',action_id:old.id});dlg.close();}catch(e){error.textContent=e.message || String(e);}}));
    footer.append(save);form.append(steps,this.smallAction('Aggiungi comando','mdi:plus',()=>add()),error,footer);
    form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;error.textContent='';try{
      const data={name:name.value,icon:icon.value,confirm:confirmation.checked,steps:rows.map(r=>({entity:r.entity.value,action:r.action.value,...(['brightness','temperature','position'].includes(r.action.value)?{value:r.value.value===''?null:Number(r.value.value)}:{})}))};
      await mutate({operation:'save',...(old?{action_id:old.id}:{}),action:data});dlg.close();
    }catch(e){error.textContent=e.message || String(e);save.disabled=false;}});
    dlg.append(this.el('p','hero-sub','Esegui più comandi in sequenza. Un errore interrompe i comandi successivi; quelli già eseguiti non vengono annullati.'),form);dlg.showModal();
  }
  slotIds(kind){
    return this.config[kind+'_slots'] || [];
  }
  readSlot(kind,id,index){
    const raw=this._hass?.states[id]?.state;
    if(!raw || raw==='unknown' || raw==='unavailable'){
      if(kind==='quick'){
        const d=(this.config.quick_actions || [])[index];
        return d?{name:d.name,service:d.service,entities:d.entities,icon:d.icon}:null;
      }
      return null;
    }
    try{
      const data=JSON.parse(raw);
      return data && typeof data.name==='string' && Array.isArray(data.entities) && ['turn_on','turn_off'].includes(data.service)?data:null;
    }catch{return null;}
  }
  allowedTargets(){
    return (this.config.editable_targets || []).filter(id=>id.startsWith('input_boolean.lab_') && this._hass?.states[id]);
  }
  slotWritable(id){
    const entity=this._hass?.states[id];
    return !!entity && entity.state!=='unavailable';
  }
  async saveSlot(id,data){
    if(!this.slotWritable(id)) throw new Error('Helper non disponibile: '+id);
    const value=JSON.stringify(data || {});
    if(Array.from(value).length>255) throw new Error('Configurazione troppo lunga: riduci nome o dispositivi.');
    await this._hass.callService('input_text','set_value',{entity_id:id,value});
  }
  addSlot(kind){
    const ids=this.slotIds(kind);
    const index=ids.findIndex((id,i)=>this.slotWritable(id) && !this.readSlot(kind,id,i));
    if(index>=0) this.openEditor(kind,ids[index],index);
  }
  refreshWidgets(){
    if(!this._quickList && !this._scheduleList) return;
    const h=this._hass;
    const snapshot=JSON.stringify([h.user?.is_admin,this._quickActions,...[...this.slotIds('quick'),...this.slotIds('schedule')].map(id=>h.states[id]?.state)]);
    if(snapshot===this._widgetSnapshot) return;
    this._widgetSnapshot=snapshot;
    for(const kind of ['quick','schedule']){
      const list=kind==='quick'?this._quickList:this._scheduleList;
      const add=kind==='quick'?this._addQuick:this._addSchedule;
      if(!list || !add) continue;
      list.replaceChildren();
      let used=0,free=0;
      this.slotIds(kind).forEach((id,index)=>{
        const writable=this.slotWritable(id);
        const data=this.readSlot(kind,id,index);
        if(!data){if(writable) free++;return;}
        used++;
        const row=this.el('div',kind==='quick'?'quick-row':'schedule-row');
        if(kind==='quick'){
          const run=this.el('button','quick');
          run.type='button';
          run.append(this.icon(data.icon || (data.service==='turn_on'?'mdi:power':'mdi:power-off')),this.el('span','',data.name));
          run.addEventListener('click',async ()=>{
            if(run.disabled) return;
            run.disabled=true;
            row.classList.add('is-running');
            try{
              const targets=data.entities.filter(x=>this.allowedTargets().includes(x));
              if(!targets.length) throw new Error('Nessun dispositivo disponibile.');
              this.error.textContent='';
              await this._hass.callService('input_boolean',data.service,{entity_id:targets});
            }catch(e){this.error.textContent='Comando non riuscito: '+(e.message || e);}
            finally{run.disabled=false;row.classList.remove('is-running');}
          });
          row.append(run);
        }else{
          row.append(this.el('span','schedule-time',data.time || '—'));
          const labels=this.el('div');
          const days=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
          const dayText=Array.isArray(data.days)?data.days.length===7?'Ogni giorno':data.days.map(d=>days[d]).filter(Boolean).join(' · '):'';
          labels.append(this.el('div','schedule-name',data.name),this.el('div','schedule-desc',dayText+' · '+(data.service==='turn_on'?'Accendi':'Spegni')+' · '+data.entities.length+' dispositivi'));
          row.append(labels);
          const toggle=this.el('button','schedule-toggle',data.enabled?'Attivo':'Pausa');
          toggle.type='button';
          toggle.disabled=!writable;
          toggle.setAttribute('aria-pressed',String(!!data.enabled));
          toggle.addEventListener('click',async ()=>{
            toggle.disabled=true;
            try{await this.saveSlot(id,{...data,enabled:!data.enabled});}
            catch(e){(this._schedulerError || this.error).textContent=e.message || String(e);}
            finally{toggle.disabled=false;}
          });
          row.append(toggle);
        }
        const edit=this.el('button','edit');
        edit.type='button';
        edit.disabled=!writable;
        edit.title='Modifica '+data.name;
        edit.setAttribute('aria-label',edit.title);
        edit.append(this.icon('mdi:pencil-outline'));
        edit.addEventListener('click',()=>this.openEditor(kind,id,index));
        row.append(edit);list.append(row);
      });
      if(kind==='quick'){
        for(const action of this._quickActions || []){list.append(this.quickActionRow(action));used++;}
        if(!used)list.append(this.el('div','empty-note','Nessuna azione rapida. Aggiungine una.'));
        add.disabled=!h.user?.is_admin || (this._quickActions || []).length>=80;
      }else{
        if(!used)list.append(this.el('div','empty-note',free?'Nessuna programmazione. Aggiungine una.':'Helper non disponibili.'));
        add.disabled=!free;
        if(this.slotIds(kind).some(id=>!this.slotWritable(id))&&used)list.append(this.el('div','empty-note','Alcuni helper non sono disponibili.'));
      }
    }
  }
  openEditor(kind,id,index){
    const schedule=kind==='schedule';
    const old=this.readSlot(kind,id,index);
    const data=old || {name:'',service:'turn_on',entities:[],time:'07:00',days:[0,1,2,3,4,5,6],enabled:true};
    const dlg=this.dialog('',old?'Modifica '+(schedule?'programma':'azione'):schedule?'Nuovo programma':'Nuova azione');
    const form=this.el('form');
    const field=(label,node)=>this.field(form,label,node);
    const name=this.el('input');
    name.type='text';name.required=true;name.maxLength=35;name.value=data.name;name.placeholder='Es. Luci sera';field('Nome',name);
    const service=this.el('select');
    for(const [value,label] of [['turn_on','Accendi / attiva'],['turn_off','Spegni / disattiva']]){
      const option=this.el('option','',label);option.value=value;service.append(option);
    }
    service.value=data.service;field('Comando',service);
    const targets=this.el('fieldset');
    targets.append(this.el('legend','','Dispositivi demo'));
    const checks=this.el('div','check-list');
    const targetInputs=[];
    for(const entity of this.allowedTargets()){
      const input=this.el('input');input.type='checkbox';input.value=entity;input.checked=data.entities.includes(entity);
      const label=this.el('label');label.append(input,this.el('span','',this._hass.states[entity].attributes.friendly_name || entity));checks.append(label);targetInputs.push(input);
    }
    targets.append(checks);form.append(targets);
    const time=this.el('input');time.type='time';time.required=true;time.value=data.time || '07:00';
    const dayInputs=[];
    const enabled=this.el('input');enabled.type='checkbox';enabled.checked=data.enabled!==false;
    if(schedule){
      field('Orario',time);
      const group=this.el('fieldset');group.append(this.el('legend','','Ripeti'));
      const days=this.el('div','days');
      ['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].forEach((d,i)=>{
        const input=this.el('input');input.type='checkbox';input.checked=(data.days || []).includes(i);input.value=String(i);
        const label=this.el('label');label.append(input,this.el('span','',d));days.append(label);dayInputs.push(input);
      });
      group.append(days);form.append(group);
      const label=this.el('label','inline-check');label.append(enabled,this.el('span','','Programmazione attiva'));form.append(label);
    }else{
      var icon=this.el('select');
      for(const [value,label] of [['mdi:lightbulb-on-outline','Luce accesa'],['mdi:lightbulb-off-outline','Luce spenta'],['mdi:power','Alimentazione'],['mdi:moon-waning-crescent','Notte'],['mdi:home','Casa'],['mdi:blinds','Tapparelle'],['mdi:shield-lock','Sicurezza']]){
        const opt=this.el('option','',label);opt.value=value;icon.append(opt);
      }
      icon.value=data.icon || 'mdi:power';field('Icona',icon);
    }
    const error=this.el('div','editor-error');error.setAttribute('role','alert');form.append(error);
    const footer=this.el('div','editor-footer');
    const save=this.el('button','save','Salva');save.type='submit';
    if(old){
      const del=this.el('button','small-action delete','Elimina');del.type='button';
      del.addEventListener('click',async ()=>{
        if(!confirm('Eliminare questa configurazione?')) return;
        del.disabled=true;save.disabled=true;
        try{await this.saveSlot(id,{});dlg.close();}catch(e){error.textContent=e.message || String(e);del.disabled=false;save.disabled=false;}
      });footer.append(del);
    }
    footer.append(save);form.append(footer);
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const entities=targetInputs.filter(x=>x.checked).map(x=>x.value);
      const days=dayInputs.filter(x=>x.checked).map(x=>Number(x.value));
      if(!name.value.trim() || !entities.length || (schedule && (!days.length || !time.value))){error.textContent='Completa il nome, i dispositivi e i giorni richiesti.';return;}
      const next={name:name.value.trim(),service:service.value,entities};
      if(schedule) Object.assign(next,{time:time.value,days,enabled:enabled.checked});
      else next.icon=icon.value || 'mdi:power';
      save.disabled=true;
      try{await this.saveSlot(id,next);dlg.close();}catch(e){error.textContent=e.message || String(e);save.disabled=false;}
    });
    dlg.append(form);
    dlg.addEventListener('close',()=>dlg.remove(),{once:true});
    this.shadowRoot.append(dlg);dlg.showModal();
  }
  scheduleActions(id){
    const domain=id.split('.')[0];
    return ({light:[['turn_on','Accendi'],['turn_off','Spegni'],['brightness','Luminosità %']],switch:[['turn_on','Accendi'],['turn_off','Spegni']],input_boolean:[['turn_on','Accendi'],['turn_off','Spegni']],climate:[['temperature','Temperatura']],cover:[['position','Posizione %']],scene:[['turn_on','Attiva scena']],automation:[['trigger','Avvia automazione']]})[domain] || [];
  }
  async openAdvancedScheduler(){
    if(!this._hass.user?.is_admin)return;this.closeHeaderPanel();
    const dlg=this.dialog('scheduler-dialog','Scheduler avanzato'),list=this.el('div','schedule-list'),error=this.el('div','editor-error');
    let schedules=[];
    const load=async()=>{const data=await this._hass.callWS({type:'hki_lab/schedules/get'});schedules=data.schedules;render();};
    const mutate=async(data)=>{await this._hass.callWS({type:'hki_lab/schedules/manage',...data});await load();};
    const edit=old=>{
      const sub=this.dialog('layout-subeditor',old?'Modifica programma':'Nuovo programma'),form=this.el('form');
      const name=this.el('input');name.required=true;name.maxLength=80;name.value=old?.name || '';this.field(form,'Nome',name);
      const trigger=this.selectOptions([['time','Orario'],['sunrise','Alba'],['sunset','Tramonto']],old?.trigger || 'time');this.field(form,'Quando',trigger);
      const time=this.el('input');time.type='time';time.value=old?.time || '07:00';this.field(form,'Orario (per trigger orario)',time);
      const days=this.el('div','days');const checks=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map((d,i)=>{const label=this.el('label'),check=this.el('input');check.type='checkbox';check.checked=(old?.days || [0,1,2,3,4,5,6]).includes(i);label.append(check,this.el('span','',d));days.append(label);return check;});form.append(days);
      const ids=Object.keys(this._hass.states).filter(id=>this.scheduleActions(id).length).sort();
      const entity=this.selectOptions([['','Scegli dispositivo'],...ids.map(id=>[id,this.cardName(id)])],old?.entity || '');entity.required=true;this.field(form,'Dispositivo',entity);
      const action=this.el('select');this.field(form,'Azione',action);
      const value=this.el('input');value.type='number';value.step='any';value.value=old?.value ?? '';this.field(form,'Valore (per temperatura, posizione o luminosità)',value);
      const actions=()=>{action.replaceChildren();for(const [id,label] of this.scheduleActions(entity.value)){const opt=this.el('option','',label);opt.value=id;action.append(opt);}};
      entity.addEventListener('change',actions);actions();if(old)action.value=old.action;
      const condition=this.selectOptions([['','Nessuna'],...Object.keys(this._hass.states).filter(id=>/^(binary_sensor|sensor|input_boolean|switch|person)\./.test(id)).map(id=>[id,this.cardName(id)])],old?.condition_entity || '');this.field(form,'Condizione facoltativa',condition);
      const expected=this.el('input');expected.value=old?.condition_state || 'on';expected.maxLength=80;this.field(form,'Stato richiesto (es. on, home)',expected);
      const enabled=this.el('input');enabled.type='checkbox';enabled.checked=old?.enabled ?? true;this.field(form,'Attiva programma',enabled);
      const save=this.el('button','save','Salva programma');save.type='submit';const err=this.el('div','editor-error');form.append(err,save);
      form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;try{const schedule={name:name.value,trigger:trigger.value,time:time.value,days:checks.flatMap((x,i)=>x.checked?[i]:[]),entity:entity.value,action:action.value,enabled:enabled.checked,...(['temperature','position','brightness'].includes(action.value)?{value:value.value===''?null:Number(value.value)}:{}),...(condition.value?{condition_entity:condition.value,condition_state:expected.value}:{})};await mutate({operation:'save',...(old?{schedule_id:old.id}:{}),schedule});sub.close();}catch(e){err.textContent=e.message || String(e);save.disabled=false;}});
      sub.append(form);sub.showModal();
    };
    const render=()=>{list.replaceChildren();for(const s of schedules){
      const row=this.el('div','layout-section'),title=this.el('div','layout-heading');title.append(this.el('strong','',s.name),this.el('span','',s.enabled?'Attivo':'Pausa'));row.append(title,this.el('p','layout-description',(s.trigger==='time'?s.time:s.trigger==='sunrise'?'Alba':'Tramonto')+' · '+this.cardName(s.entity)+' · '+s.action));
      const tools=this.el('div','layout-toolbar');tools.append(this.smallAction('Modifica','mdi:pencil',()=>edit(s)),this.smallAction(s.enabled?'Pausa':'Attiva','mdi:power',async()=>{try{await mutate({operation:'save',schedule_id:s.id,schedule:{...s,enabled:!s.enabled}});}catch(e){error.textContent=e.message || String(e);}}),this.smallAction('Elimina','mdi:delete-outline',async()=>{if(confirm('Eliminare il programma?'))try{await mutate({operation:'delete',schedule_id:s.id});}catch(e){error.textContent=e.message || String(e);}}));row.append(tools);list.append(row);
    }if(!schedules.length)list.append(this.el('p','empty-note','Nessun programma avanzato.'));};
    dlg.append(this.el('p','hero-sub','Programmi eseguiti da Home Assistant anche a browser chiuso. I programmi legacy restano nello Scheduler originale.'),this.smallAction('Nuovo programma','mdi:plus',()=>edit(null)),list,error);dlg.showModal();try{await load();}catch(e){error.textContent=e.message || String(e);}
  }
  openScheduler(){
    if(this._schedulerDialog?.open) return;
    this.closeHeaderPanel();
    const dlg=this.dialog('scheduler-dialog','Scheduler');
    const tools=this.el('div','widget-head');
    tools.style.marginTop='16px';
    this._addSchedule=this.smallAction('Nuovo','mdi:plus',()=>this.addSlot('schedule'));
    tools.append(this.el('strong','','Programmazioni'),this._addSchedule);
    this._scheduleList=this.el('div','schedule-list');
    this._schedulerError=this.el('div','error');
    this._schedulerError.setAttribute('role','alert');
    dlg.append(this.el('div','hero-sub','Programma i tuoi dispositivi, anche a browser chiuso.'),tools,this._scheduleList,this._schedulerError);
    this._schedulerDialog=dlg;
    dlg.addEventListener('close',()=>{
      this._scheduleList=null;this._addSchedule=null;this._schedulerError=null;this._schedulerDialog=null;
      this._widgetSnapshot=null;dlg.remove();
      this._profileBtn.focus();
    },{once:true});
    this.shadowRoot.append(dlg);
    this._widgetSnapshot=null;
    this.refreshWidgets();
    dlg.showModal();
  }
  securityState(state){
    if(['on','armed_home','armed_away','armed_night','armed_vacation','armed_custom_bypass'].includes(state)) return {icon:'mdi:lock',label:'Inserito',tone:'secure'};
    if(['off','disarmed'].includes(state)) return {icon:'mdi:lock-open-variant-outline',label:'Disinserito',tone:'idle'};
    if(state==='triggered') return {icon:'mdi:shield-alert',label:'Allarme scattato',tone:'alert'};
    if(['arming','pending','disarming'].includes(state)) return {icon:'mdi:lock-clock',label:'In transizione',tone:'pending'};
    return {icon:'mdi:shield-off-outline',label:'Non disponibile',tone:'unknown'};
  }
  detailState(entry,id){
    const entity=this._hass?.states[id];
    const state=entity?.state;
    const available=state!==undefined && !['unknown','unavailable'].includes(state);
    const attrs=entity?.attributes || {};
    const rule=(entry.detail_labels || {})[id] || {};
    const domain=id.split('.')[0];
    const active=available && (domain==='climate'?['heating','cooling','drying','fan','preheating'].includes(attrs.hvac_action):['on','open','opening','triggered','unlocked','heat','cool','heat_cool','auto'].includes(state));
    let label=available?(rule[state] || ({on:'Attivo',off:'Spento',open:'Aperto',closed:'Chiuso',opening:'In apertura',closing:'In chiusura',heat:'Riscaldamento',cool:'Raffrescamento',locked:'Bloccato',unlocked:'Sbloccato'})[state] || state):'Non disponibile';
    if(entry.kind==='security' && id===entry.entity) label=this.securityState(state).label;
    if(domain==='climate' && active) label=({heating:'Riscaldamento',cooling:'Raffrescamento',drying:'Deumidificazione',fan:'Ventilazione',preheating:'Preriscaldamento'})[attrs.hvac_action] || label;
    if(available && attrs.unit_of_measurement) label+=' '+attrs.unit_of_measurement;
    return {id,entity,available,active,label,name:attrs.friendly_name || id,icon:attrs.icon || entry.icon || 'mdi:information-outline'};
  }
  activeDetails(entry){
    const ids=[...new Set(entry.details || (entry.entity?[entry.entity]:[]))].filter(id=>!(entry.kind==='security' && id===entry.entity));
    const details=ids.map(id=>this.detailState(entry,id));
    return {active:details.filter(d=>d.active),unavailable:details.filter(d=>!d.available),total:details.length};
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
    if(entry.profile){
      this._headerPanel.append(top,this.el('p','',this.date.textContent));
      const items=[['Scheduler','mdi:calendar-clock',()=>this.openAdvancedScheduler(),true],['Dashboard condivisa','mdi:view-dashboard-edit-outline',()=>this.openLayoutEditor(),true],['Impostazioni HKI','mdi:cog-outline',()=>this.openSettingsCenter(),false]];
      for(const [name,icon,fn,admin] of items){
        if(admin&&!this._hass.user?.is_admin)continue;
        this._headerPanel.append(this.settingsLink(name,icon,fn));
      }
      if(this.config.navigation?.some(n=>n.path==='/hki-lab/demo')&&this.layoutKey()!=='demo')this._headerPanel.append(this.settingsLink('Esempi e test','mdi:flask-outline',()=>{location.href=this.withChrome('/hki-lab/demo');}));
      return;
    }
    const {active,unavailable,total}=this.activeDetails(entry);
    const state=entry.entity?this._hass.states[entry.entity]?.state:undefined;
    const security=entry.kind==='security';
    this._headerPanel.append(top);
    if(security) this._headerPanel.append(this.el('p','','Allarme: '+this.securityState(state).label));
    if(active.length) this._headerPanel.append(this.el('p','',active.length+' '+(active.length===1?'entità attiva o aperta':'entità attive o aperte')));
    if(!active.length){
      const empty=this.el('div','status-empty'+(unavailable.length || !total?' incomplete':''));
      empty.append(this.icon(unavailable.length || !total?'mdi:information-outline':'mdi:check-circle-outline'),this.el('span','',!total?'Nessun sensore associato.':unavailable.length?'Nessuna attività rilevata nei sensori disponibili.':security?'Nessuna apertura o movimento rilevato.':'Nessun dispositivo attivo.'));
      this._headerPanel.append(empty);
    }
    for(const d of active){
      const btn=this.el('button','entity-detail'+(d.active?' is-active':''));
      const label=this.el('span','entity-label');
      label.append(this.icon(d.icon),this.el('span','',d.name));
      btn.append(label,this.el('span','state',d.label));
      btn.type='button';
      btn.disabled=!d.entity;
      btn.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:d.id},bubbles:true,composed:true})));
      this._headerPanel.append(btn);
    }
    if(unavailable.length){
      const warning=this.el('div','status-warning');
      warning.append(this.icon('mdi:alert-circle-outline'),this.el('span','',unavailable.length+' '+(unavailable.length===1?'entità non disponibile':'entità non disponibili')));
      this._headerPanel.append(warning);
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
    if(this._prefsUser!==h.user?.id){this._prefsUser=h.user?.id;this.applyPreferences();}
    this._headingEl.textContent=this.layoutKey().startsWith('page_')?this.pageName():this.config.title === 'greeting' ? greeting : this.config.title || 'Home';
    for(const item of this._headerBadges){
      const state=item.entry.entity ? h.states[item.entry.entity]?.state : undefined;
      const available=state!==undefined && !['unknown','unavailable'].includes(state);
      const {active,unavailable}=this.activeDetails(item.entry);
      const n=active.length;
      const show=n>0;
      item.btn.classList.toggle('has-count',show);
      item.badge.hidden=!show;
      item.badge.textContent=show ? String(n) : '';
      if(item.entry.kind==='security'){
        const s=this.securityState(state);
        item.glyph.setAttribute('icon',s.icon);
        for(const tone of ['secure','alert','pending']) item.btn.classList.toggle('security-'+tone,s.tone===tone);
        item.btn.classList.remove('has-count');
        item.badge.hidden=s.tone!=='alert' && !show;
        item.badge.textContent=s.tone==='alert'?'!':show?String(n):'';
        item.btn.title='Sicurezza: '+s.label;
        item.btn.setAttribute('aria-label',item.btn.title);
      }else{
        item.btn.title=(item.entry.name || 'Stato')+': '+n+' attivi'+(unavailable.length?', '+unavailable.length+' non disponibili':'');
        item.btn.setAttribute('aria-label',item.btn.title);
      }
    }
    if(this._openHeader){
      const entry=this._openHeader.entry;
      const snapshot=JSON.stringify([h.user?.name,this.date.textContent,entry.entity?h.states[entry.entity]?.state:null,(entry.details || []).map(id=>[h.states[id]?.state,h.states[id]?.attributes?.friendly_name,h.states[id]?.attributes?.hvac_action])]);
      if(this._openHeader.snapshot!==snapshot){this._openHeader.snapshot=snapshot;this.renderHeaderPanel();}
    }
    this.refreshHealth();
    if(this._energyDialog?.open)this._renderEnergy?.();
    this.refreshRoomLinks();this.refreshDeviceLaunches();
    this.refreshInfo();
    this.refreshSpecial();
    this.refreshAdvanced();
    this.refreshExtra();
    this.refreshNative();
    this.refreshWidgets();
    for(const t of this.tiles) {
      const entity=h.states[t.entity.entity];
      const active=entity?.state==='on';
      t.name.textContent=t.entity.name || entity?.attributes?.friendly_name || t.entity.entity;
      const disabled=!entity || ['unknown','unavailable'].includes(entity.state);
      t.toggle.disabled=disabled;
      t.toggle.setAttribute('aria-pressed',String(active));
      t.tile.classList.toggle('on',active);
      t.tile.classList.toggle('is-unavailable',disabled);
      t.state.textContent=disabled?'Non disponibile':active?(t.entity.on_label || 'Attivo'):entity.state==='off'?(t.entity.off_label || 'Non attivo'):entity.state;
      t.glyph.setAttribute('icon',t.entity.icon || entity?.attributes?.icon || (t.entity.entity.startsWith('switch.')?'mdi:power-plug':'mdi:lightbulb'));
    }
  }
}
if(!customElements.get('hki-lab-card')) customElements.define('hki-lab-card', HkiLabCard);
class HkiDashboardStrategy extends HTMLElement {
  static registryDependencies=[];
  static noEditor=true;
  static getCreateSuggestions(){return {title:'HKI Lab',icon:'mdi:home-outline'};}
  static async generate(){return HkiLabCard.dashboardConfig();}
}
if(!customElements.get('ll-strategy-dashboard-hki-lab'))customElements.define('ll-strategy-dashboard-hki-lab',HkiDashboardStrategy);
if(typeof window!=='undefined'){
  window.customStrategies=window.customStrategies || [];
  if(!window.customStrategies.some(x=>x.type==='hki-lab'&&x.strategyType==='dashboard'))window.customStrategies.push({type:'hki-lab',strategyType:'dashboard',name:'HKI Lab',description:'Dashboard HKI con Home e stanze configurabili dall’interfaccia.'});
}
