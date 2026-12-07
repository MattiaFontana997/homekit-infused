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
      .header{min-height:62px;padding:8px 18px;gap:14px;box-shadow:none}
      .header h1{font-size:clamp(20px,1.7vw,24px)}
      .header .date{font-size:11px;margin:3px 0 0}
      .header-actions{gap:7px}
      .header-actions .round{width:34px;height:34px;flex-basis:34px}
      .header-actions .round ha-icon{--mdc-icon-size:18px}
      .header-actions .bubble{min-width:16px;height:16px;font-size:9px}
      .side-panel{padding:16px;min-height:0}
      .widget-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
      .widget-head h2{margin:0}
      .small-action{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--hki-line);border-radius:11px;padding:8px 10px;color:var(--hki-accent);font-size:12px;font-weight:650;white-space:nowrap}
      .small-action ha-icon{--mdc-icon-size:17px}
      .quick-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}
      .quick-row{display:flex;align-items:center;min-width:0;border:1px solid var(--hki-line);border-radius:13px;background:color-mix(in srgb,var(--primary-text-color) 3%,var(--hki-surface))}
      .quick-row .quick{border:0;background:none;min-width:0;flex:1;min-height:48px;padding:8px;gap:7px;font-size:13px;overflow-wrap:anywhere}
      .quick-row .quick ha-icon{flex-shrink:0;--mdc-icon-size:19px}
      .quick-row .edit{padding:8px 5px;color:var(--secondary-text-color);flex-shrink:0}
      .edit ha-icon{--mdc-icon-size:17px}
      .scheduler{margin-top:22px;padding:18px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface)}
      .scheduler h2{font-size:20px}
      .schedule-list{display:grid;gap:8px;margin-top:12px}
      .schedule-row{display:grid;grid-template-columns:55px minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:11px;border:1px solid var(--hki-line);border-radius:13px}
      .schedule-time{font-size:17px;font-weight:750;font-variant-numeric:tabular-nums}
      .schedule-name{font-weight:650;font-size:14px;overflow-wrap:anywhere}
      .schedule-desc{font-size:12px;color:var(--secondary-text-color);margin-top:4px;overflow-wrap:anywhere}
      .schedule-toggle{border-radius:20px;padding:6px 9px;border:1px solid var(--hki-line);font-size:11px;color:var(--secondary-text-color)}
      .schedule-toggle[aria-pressed=true]{color:var(--hki-accent);background:color-mix(in srgb,var(--hki-accent) 15%,var(--hki-surface));border-color:transparent}
      .empty-note{padding:8px 0;font-size:13px;color:var(--secondary-text-color)}
      .editor{color:var(--primary-text-color);background:var(--hki-surface);border:1px solid var(--hki-line);border-radius:22px;padding:20px;width:min(460px,calc(100vw - 28px));max-height:85dvh;overflow:auto;box-shadow:0 20px 70px rgb(0 0 0 / 24%)}
      .editor::backdrop{background:rgb(0 0 0 / 40%);backdrop-filter:blur(3px)}
      .editor form{display:grid;gap:13px}
      .editor h2{margin:0;font-size:20px}
      .editor label{display:grid;gap:5px;font-size:13px;font-weight:600}
      .editor input:not([type=checkbox]),.editor select{width:100%;font:inherit;color:var(--primary-text-color);background:var(--primary-background-color,var(--hki-surface));border:1px solid var(--hki-line);border-radius:10px;padding:9px}
      .editor fieldset{border:1px solid var(--hki-line);border-radius:12px;margin:0;padding:10px;min-width:0}
      .editor legend{font-size:13px;font-weight:650}
      .editor .check-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-height:180px;overflow:auto}
      .editor .check-list label,.editor .inline-check{display:flex;align-items:center;gap:6px;overflow-wrap:anywhere}
      .editor input[type=checkbox]{accent-color:var(--hki-accent)}
      .editor .days{display:flex;flex-wrap:wrap;gap:6px}
      .editor .days label{display:flex;align-items:center;gap:3px;font-size:12px}
      .editor-footer{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap}
      .editor .save{background:var(--hki-accent);color:var(--text-primary-color,#fff);border-radius:11px;padding:10px 14px;font-weight:650}
      .editor .delete{color:var(--hki-alert);margin-right:auto}
      .editor-error{font-size:12px;color:var(--hki-alert)}
      @media(max-width:750px){.header{padding:9px 12px;min-height:0;gap:9px}.header-actions{gap:6px}.header-actions .round{width:32px;height:32px;flex-basis:32px}.quick-list{grid-template-columns:repeat(2,minmax(0,1fr))}.scheduler{padding:13px}.schedule-row{grid-template-columns:48px minmax(0,1fr) auto auto;gap:6px;padding:9px}.schedule-time{font-size:15px}}
      @media(max-width:360px){.quick-list{grid-template-columns:1fr}}
      .header-actions .round.security-secure{color:var(--success-color,#238b45);background:color-mix(in srgb,var(--success-color,#238b45) 13%,var(--hki-header));border-color:color-mix(in srgb,var(--success-color,#238b45) 35%,transparent)}
      .header-actions .round.security-alert{color:var(--hki-alert);background:color-mix(in srgb,var(--hki-alert) 13%,var(--hki-header))}
      .header-actions .round.security-pending{color:var(--warning-color,#b87b00);background:color-mix(in srgb,var(--warning-color,#b87b00) 13%,var(--hki-header))}
      .header-panel{max-height:min(65vh,480px);overflow:auto;width:min(385px,calc(100% - 24px))}
      .profile-item{display:flex;width:100%;align-items:center;gap:12px;padding:13px 10px;border:1px solid var(--hki-line);border-radius:14px;margin-top:8px;font-size:14px;font-weight:650}
      .profile-item ha-icon:first-child{color:var(--hki-accent)}
      .profile-item span{flex:1}
      .entity-detail .entity-label{display:flex;align-items:center;gap:9px;min-width:0;overflow-wrap:anywhere}
      .entity-detail .entity-label ha-icon{flex-shrink:0;--mdc-icon-size:19px;color:var(--secondary-text-color)}
      .entity-detail .state{flex-shrink:0;max-width:45%;text-align:right}
      .entity-detail.is-active .state{color:var(--hki-accent);font-weight:650}
      .scheduler-dialog{width:min(690px,calc(100vw - 28px))}
      .scheduler-dialog .schedule-list{margin-top:16px}
      .scheduler-dialog .hero-sub{margin-top:9px}
      .scheduler-dialog .error{margin:8px 0 0}
      .status-empty{display:flex;align-items:center;gap:10px;padding:12px 0;color:var(--secondary-text-color);font-size:13px}
      .status-empty ha-icon{color:var(--success-color,#238b45);--mdc-icon-size:21px}
      .status-empty.incomplete ha-icon{color:var(--warning-color,#b87b00)}
      .status-warning{display:flex;align-items:center;gap:7px;margin-top:12px;font-size:12px;color:var(--secondary-text-color)}
      .status-warning ha-icon{color:var(--warning-color,#b87b00);--mdc-icon-size:16px}
      .shell{max-width:1450px;padding-top:20px}
      .sections-layout{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:22px 18px;align-items:start}
      .hki-section{grid-column:span 12;min-width:0}
      .hki-section[data-width="half"]{grid-column:span 6}
      .hki-section[data-width="third"]{grid-column:span 4}
      .hki-section[data-width="two-thirds"]{grid-column:span 8}
      .hki-section .section-head{margin:0 0 12px;align-items:center}
      .section-title{display:flex;align-items:center;gap:8px;min-width:0}
      .section-title ha-icon{color:var(--secondary-text-color);--mdc-icon-size:20px}
      .section-title h2{font-size:20px;letter-spacing:-.025em}
      .hki-section .tiles{grid-template-columns:repeat(var(--section-cols,4),minmax(0,1fr));gap:10px}
      .hki-section .tile .toggle{min-height:110px;padding:13px;gap:12px}
      .hki-section .toggle ha-icon{width:37px;height:37px;--mdc-icon-size:22px;border-radius:12px}
      .hki-section .tile .name{font-size:14px}
      .hki-section .tile .state{font-size:12px}
      .hki-section .details{top:9px;right:9px}
      .hki-section .status-dot{top:15px;right:39px}
      .quick-surface{padding:14px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface)}
      .quick-surface .quick-list{margin:0;grid-template-columns:repeat(auto-fit,minmax(145px,1fr))}
      .info-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px}
      .info-tile{min-width:0;min-height:100px;border:1px solid var(--hki-line);border-radius:var(--hki-radius);background:var(--hki-surface);padding:14px;display:grid;gap:8px;text-align:left}
      .info-tile .info-top{display:flex;align-items:center;gap:7px;color:var(--secondary-text-color);font-size:12px}
      .info-top ha-icon{--mdc-icon-size:19px;color:var(--hki-accent)}
      .info-value{font-size:23px;font-weight:720;letter-spacing:-.035em;font-variant-numeric:tabular-nums}
      .info-tile:disabled{cursor:default;opacity:1}
      .info-tile .info-sub{font-size:12px;color:var(--secondary-text-color)}
      @media(max-width:850px){.hki-section[data-width]{grid-column:span 12}.sections-layout{gap:20px}}
      @media(max-width:550px){.hki-section .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.hki-section .tile .toggle{min-height:105px}.section-title h2{font-size:18px}}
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
      const glyph=this.icon(entry.icon || 'mdi:circle-outline');
      btn.append(glyph);
      const badge=this.el('span','bubble');
      badge.hidden=true;
      btn.append(badge);
      btn.setAttribute('aria-label',entry.name || 'Stato');
      btn.setAttribute('aria-expanded','false');
      btn.addEventListener('click',()=>this.showHeaderPanel(entry,btn));
      actions.append(btn);
      this._headerBadges.push({entry,btn,badge,glyph});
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
    this._infoTiles=[];
    this._quickList=null;
    this._scheduleList=null;
    this._schedulerDialog=null;
    const sections=this.el('div','sections-layout');
    const definitions=Array.isArray(this.config.sections)?this.config.sections:[{title:this.config.section || 'Preferiti',type:'entities',entities:this.config.entities}];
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
        this._addQuick=this.smallAction('Aggiungi','mdi:plus',()=>this.addSlot('quick'));
        head.append(this._addQuick);
        const surface=this.el('div','quick-surface');
        this._quickList=this.el('div','quick-list');
        surface.append(this._quickList);panel.append(surface);
      }else if(section.type==='info'){
        const grid=this.el('div','info-grid');
        for(const entry of (section.items || [])){
          const tile=this.el('button','info-tile');
          tile.type='button';
          const top=this.el('div','info-top');
          top.append(this.icon(entry.icon || 'mdi:information-outline'),this.el('span','',entry.name || entry.entity));
          const value=this.el('div','info-value','—');
          const sub=this.el('div','info-sub');
          tile.append(top,value,sub);
          tile.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entry.entity},bubbles:true,composed:true})));
          grid.append(tile);this._infoTiles.push({entry,tile,value,sub});
        }
        panel.append(grid);
      }else if(section.type==='entities'){
        const entities=(section.entities || []).map(e=>typeof e==='string'?byId.get(e):e).filter(Boolean);
        if(!entities.length) continue;
        const grid=this.el('div','tiles');
        grid.style.setProperty('--section-cols',String(Math.max(1,Math.min(6,Number(section.columns)||4))));
        this.buildTiles(grid,entities);panel.append(grid);
      }else continue;
      sections.append(panel);
    }
    shell.append(sections);
    this.error=this.el('div','error');
    this.error.setAttribute('role','status');
    this._widgetSnapshot=null;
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
  buildTiles(grid,entities){
    for (const entity of entities) {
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
  }
  refreshInfo(){
    const weatherLabels={'sunny':'Sole','clear-night':'Sereno','partlycloudy':'Parzialmente nuvoloso','cloudy':'Nuvoloso','rainy':'Pioggia','pouring':'Pioggia intensa','snowy':'Neve','fog':'Nebbia','windy':'Ventoso','lightning':'Temporale','hail':'Grandine'};
    for(const {entry,tile,value,sub} of this._infoTiles || []){
      const entity=this._hass.states[entry.entity];
      const available=!!entity && !['unknown','unavailable'].includes(entity.state);
      tile.disabled=!entity;
      if(!available){value.textContent='—';sub.textContent='Non disponibile';continue;}
      if(entry.entity.startsWith('weather.')){
        const t=entity.attributes.temperature;
        value.textContent=t!==undefined && t!==null?String(t)+' '+(entity.attributes.temperature_unit || '°C'):'—';
        sub.textContent=weatherLabels[entity.state] || entity.state;
      }else{
        const unit=entity.attributes.unit_of_measurement || entry.unit || '';
        value.textContent=entity.state+(unit?' '+unit:'');
        sub.textContent=entry.description || '';
      }
    }
  }
  smallAction(label,glyph,callback){
    const btn=this.el('button','small-action');
    btn.type='button';
    btn.append(this.icon(glyph),this.el('span','',label));
    btn.addEventListener('click',callback);
    return btn;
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
    const snapshot=JSON.stringify([...this.slotIds('quick'),...this.slotIds('schedule')].map(id=>h.states[id]?.state));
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
            try{
              const targets=data.entities.filter(x=>this.allowedTargets().includes(x));
              if(!targets.length) throw new Error('Nessun dispositivo disponibile.');
              this.error.textContent='';
              await this._hass.callService('input_boolean',data.service,{entity_id:targets});
            }catch(e){this.error.textContent='Comando non riuscito: '+(e.message || e);}
            finally{run.disabled=false;}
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
      if(!used) list.append(this.el('div','empty-note',free?(kind==='quick'?'Nessuna azione rapida':'Nessuna programmazione. Aggiungine una.'):'Helper non disponibili.'));
      add.disabled=!free;
      if(this.slotIds(kind).some(id=>!this.slotWritable(id)) && used) list.append(this.el('div','empty-note','Alcuni helper non sono disponibili: modifiche temporaneamente limitate.'));
    }
  }
  openEditor(kind,id,index){
    const schedule=kind==='schedule';
    const old=this.readSlot(kind,id,index);
    const data=old || {name:'',service:'turn_on',entities:[],time:'07:00',days:[0,1,2,3,4,5,6],enabled:true};
    const dlg=this.el('dialog','editor');
    const form=this.el('form');
    const heading=this.el('div','widget-head');
    heading.append(this.el('h2','',old?'Modifica '+(schedule?'programma':'azione'):schedule?'Nuovo programma':'Nuova azione'),this.smallAction('Chiudi','mdi:close',()=>dlg.close()));
    form.append(heading);
    const field=(label,node)=>{const wrap=this.el('label');wrap.append(this.el('span','',label),node);form.append(wrap);};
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
  openScheduler(){
    if(this._schedulerDialog?.open) return;
    this.closeHeaderPanel();
    const dlg=this.el('dialog','editor scheduler-dialog');
    const head=this.el('div','widget-head');
    head.append(this.el('h2','','Scheduler'),this.smallAction('Chiudi','mdi:close',()=>dlg.close()));
    const tools=this.el('div','widget-head');
    tools.style.marginTop='16px';
    this._addSchedule=this.smallAction('Nuovo','mdi:plus',()=>this.addSlot('schedule'));
    tools.append(this.el('strong','','Programmazioni'),this._addSchedule);
    this._scheduleList=this.el('div','schedule-list');
    this._schedulerError=this.el('div','error');
    this._schedulerError.setAttribute('role','alert');
    dlg.append(head,this.el('div','hero-sub','Programma i tuoi dispositivi, anche a browser chiuso.'),tools,this._scheduleList,this._schedulerError);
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
      const link=this.el('button','profile-item');
      link.type='button';
      link.append(this.icon('mdi:calendar-clock'),this.el('span','','Scheduler'),this.icon('mdi:chevron-right'));
      link.addEventListener('click',()=>this.openScheduler());
      this._headerPanel.append(link);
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
    this._headingEl.textContent=this.config.title === 'greeting' ? greeting : this.config.title || 'Home';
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
    this.refreshInfo();
    this.refreshWidgets();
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
