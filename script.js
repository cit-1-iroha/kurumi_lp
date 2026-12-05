(() => {
  'use strict';

  /* =========================================================================
   * 1. ナビゲーション & FAQ アコーディオン
   * ========================================================================= */
  const navToggle = document.querySelector('.nav-toggle');
  const siteNav = document.getElementById('site-nav');

  function setNavOpen(open) {
    if (!navToggle || !siteNav) return;
    siteNav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
  }

  if (navToggle && siteNav) {
    navToggle.addEventListener('click', () => {
      setNavOpen(!siteNav.classList.contains('is-open'));
    });

    siteNav.querySelectorAll('a, button').forEach(el => {
      el.addEventListener('click', () => setNavOpen(false));
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && siteNav.classList.contains('is-open')) {
        setNavOpen(false);
        navToggle.focus();
      }
    });
  }

  document.querySelectorAll('.faq-q').forEach(button => {
    button.addEventListener('click', () => {
      const targetId = button.getAttribute('aria-controls');
      const answer = targetId ? document.getElementById(targetId) : null;
      if (!answer) return;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!expanded));
      answer.hidden = expanded;
    });
  });

  /* =========================================================================
   * 2. くるみチャットボット ランタイム（Shadow DOM分離・実機デモ用）
   * ========================================================================= */
  function createChatbot(CONFIG, options) {
    options = options || {};
    const HOST_ID = 'kurumi-chatbot-widget-v1';
    const MAX_VISITS = 1000;

    if (document.getElementById(HOST_ID)) {
      return null;
    }

    const nodes = CONFIG && CONFIG.nodes;
    const owns = key => typeof key === 'string' && nodes && Object.prototype.hasOwnProperty.call(nodes, key);
    const safeURL = value => {
      const url = new URL(value, document.baseURI);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
        throw new Error('リンクはHTTP(S)のみ指定できます。');
      }
      return url.href;
    };
    const ANIMATIONS = ['none', 'fade', 'slide', 'pop', 'bounce'];
    const appearance = {
      launcherDelay: 0,
      launcherAnimation: 'pop',
      teaserEnabled: true,
      teaserDelay: 3,
      teaserAnimation: 'slide',
      ...(CONFIG && CONFIG.appearance)
    };
    const urlOk = value => { try { safeURL(value); return true; } catch { return false; } };
    const validRun = r => typeof r === 'string' || (r && typeof r === 'object' && typeof r.t === 'string'
      && (r.b === undefined || typeof r.b === 'boolean')
      && (r.s === undefined || r.s === 'small' || r.s === 'large')
      && (r.u === undefined || (typeof r.u === 'string' && urlOk(r.u))));
    const validBubble = b => typeof b === 'string' || (Array.isArray(b) && b.every(validRun));
    const plain = b => (typeof b === 'string' ? b : b.map(r => (typeof r === 'string' ? r : r.t)).join(''));
    const devices = { pc: true, tablet: true, mobile: true, ...(CONFIG && CONFIG.appearance && CONFIG.appearance.launcherDevices) };
    const typingSettings = { minDelay: 650, perCharacter: 28, maxDelay: 3200, ...(CONFIG && CONFIG.typing) };

    try {
      if (!CONFIG || typeof CONFIG !== 'object' || !nodes || typeof nodes !== 'object') throw new Error('設定が不正です。');
      if (!owns(CONFIG.start)) throw new Error('開始ノードが見つかりません。');
      for (const id of Object.keys(nodes)) {
        const node = nodes[id];
        const texts = Array.isArray(node.message) ? node.message : [node.message];
        if (!texts.length || !texts.every(validBubble)) throw new Error(id + ': message の形式を確認してください。');
        if (node.choices !== undefined && !Array.isArray(node.choices)) throw new Error(id + ': choices は配列で指定してください。');
        for (const choice of node.choices || []) {
          if (typeof choice.label !== 'string' || !owns(choice.next)) throw new Error(id + ': 選択肢または分岐先を確認してください。');
        }
      }
      if (!ANIMATIONS.includes(appearance.launcherAnimation)) appearance.launcherAnimation = 'none';
      if (!ANIMATIONS.includes(appearance.teaserAnimation)) appearance.teaserAnimation = 'none';
    } catch (error) {
      console.error('[くるみチャットボット]', error.message);
      return null;
    }

    const host = document.createElement('div');
    host.id = HOST_ID;
    for (const [key, value] of Object.entries({
      all: 'initial',
      position: 'fixed',
      inset: '0',
      'z-index': '2147483000',
      'pointer-events': 'none',
      display: 'block'
    })) {
      host.style.setProperty(key, value, 'important');
    }

    const root = host.attachShadow({ mode: 'open' });
    const avatarSVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 3v3M10 3h4"/><rect x="5" y="6" width="14" height="13" rx="3" fill="#fff"/><path d="M2 10v5M22 10v5M9 15h6"/><circle cx="9" cy="11" r="1" fill="currentColor"/><circle cx="15" cy="11" r="1" fill="currentColor"/></svg>';

    root.innerHTML = `
      <style>
      :host { color-scheme: light; }
      * { box-sizing: border-box; }
      .widget { --primary: #00a2dc; --ink: #fff; --accent: #f3f3f2; --radius: 8px; font: 13px/1.7 system-ui, -apple-system, 'Segoe UI', 'Noto Sans JP', sans-serif; color: #333; direction: ltr; }
      button, a { -webkit-tap-highlight-color: transparent; }
      button { font: inherit; cursor: pointer; }
      button:focus-visible, a:focus-visible, [tabindex]:focus-visible { outline: 3px solid #078494; outline-offset: 3px; }
      [hidden] { display: none !important; }
      .launcher { pointer-events: auto; position: fixed; right: 20px; bottom: max(20px, env(safe-area-inset-bottom)); width: 56px; height: 56px; border: 0; border-radius: var(--radius); color: var(--ink); background: var(--primary); box-shadow: 0 6px 20px #142c3e26; display: grid; place-items: center; }
      .launcher svg { width: 27px; height: 27px; }
      .panel { pointer-events: auto; position: fixed; right: 20px; bottom: calc(88px + env(safe-area-inset-bottom)); width: min(340px, calc(100vw - 40px)); height: min(460px, calc(100vh - 112px)); height: min(460px, calc(100dvh - 112px - env(safe-area-inset-bottom))); min-height: 0; display: flex; flex-direction: column; background: #fff; border-radius: var(--radius); overflow: hidden; box-shadow: 0 8px 32px #142c3e20; border: 1px solid #e5e5e5; }
      .widget.left .launcher, .widget.left .panel { right: auto; left: 20px; }
      .header { flex-shrink: 0; min-height: 60px; background: var(--primary); color: var(--ink); padding: 12px 14px; display: flex; align-items: center; gap: 10px; }
      .avatar { display: grid; place-items: center; width: 32px; height: 32px; flex-shrink: 0; background: #eaf7fc; border: 1px solid #d3eaf3; border-radius: var(--radius); color: #267897; }
      .avatar svg { width: 24px; height: 24px; }
      .heading { min-width: 0; flex: 1; }
      h2 { margin: 0; font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
      .subtitle { margin: 2px 0 0; font-size: 11px; opacity: .85; overflow-wrap: anywhere; }
      .close { flex-shrink: 0; width: 32px; height: 32px; border: 0; border-radius: var(--radius); background: transparent; color: inherit; font-size: 24px; font-weight: 300; line-height: 1; }
      .close:hover { background: #ffffff22; }
      .conversation { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; background: #fff; padding: 16px 12px; scrollbar-width: thin; }
      .message-row { display: flex; align-items: flex-start; gap: 9px; margin-bottom: 9px; }
      .message-row .avatar { width: 25px; height: 25px; }
      .message-row .avatar svg { width: 19px; height: 19px; }
      .message-row.continuation .avatar { visibility: hidden; }
      .message-row.user { justify-content: flex-end; padding-left: 34px; }
      .message { width: fit-content; min-width: 0; max-width: calc(100% - 34px); padding: 9px 12px; border-radius: var(--radius); margin: 0; background: var(--accent); white-space: pre-wrap; overflow-wrap: anywhere; }
      .message.user { max-width: 100%; background: var(--primary); color: var(--ink); }
      .actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 2px 0 0 34px; }
      .actions:empty { display: none; }
      .choice { display: inline-block; max-width: 100%; padding: 5px 9px; border: 1px solid #6a7479; border-radius: var(--radius); background: #fff; color: #30393e; text-align: left; font: inherit; font-size: 12px; line-height: 1.6; text-decoration: none; overflow-wrap: anywhere; }
      .choice:hover { background: #f0f8fc; border-color: #0089bc; }
      .widget.round .launcher { border-radius: 50%; }
      /* 端末別の非表示（PC: 1025px以上 / タブレット: 768〜1024px / モバイル: 767px以下） */
      @media (min-width: 1025px) { .widget.hide-pc { display: none; } }
      @media (min-width: 768px) and (max-width: 1024px) { .widget.hide-tablet { display: none; } }
      @media (max-width: 767px) { .widget.hide-mobile { display: none; } }
      .choice { border-radius: 4px; }
      .message { border-radius: 6px; }
      .rb { font-weight: 700; }
      .rs-small { font-size: .85em; }
      .rs-large { font-size: 1.25em; }
      .rich-link { color: #0a6f94; text-decoration: underline; overflow-wrap: anywhere; }
      .message.user .rich-link { color: inherit; }
      .end { margin: 2px 0; color: #748087; font-size: 11px; }
      .typing .message { display: inline-flex; align-items: center; gap: 9px; color: #6d767b; font-size: 12px; }
      .dots { display: inline-flex; gap: 3px; }
      .dots i { width: 4px; height: 4px; background: #88969e; border-radius: var(--radius); animation: pulse 1.1s infinite ease-in-out; }
      .dots i:nth-child(2) { animation-delay: .15s; }
      .dots i:nth-child(3) { animation-delay: .3s; }
      @keyframes pulse { 0%, 70%, 100% { opacity: .35; transform: translateY(0); } 35% { opacity: 1; transform: translateY(-2px); } }
      @media (prefers-reduced-motion: reduce) { .dots i { animation: none; opacity: .7; } }
      .footer { flex-shrink: 0; padding: 0 12px 12px; background: #fff; }
      .tools { display: flex; justify-content: flex-end; gap: 10px; padding: 3px 0 7px; }
      .tool { border: 0; border-radius: var(--radius); background: transparent; color: #7a858b; padding: 3px 0; font-size: 10px; }
      .tool:disabled { opacity: .4; cursor: default; }
      .input-hint { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; border: 1px solid #c6cbce; border-radius: var(--radius); padding: 6px 10px; color: #8a949a; font-size: 11px; }
      .input-hint svg { width: 16px; height: 16px; flex-shrink: 0; }
      .powered { margin: 0; text-align: left; color: #8a949a; font-size: 11px; }
      .powered a { color: inherit; text-decoration: underline; }
      .teaser { pointer-events: auto; position: fixed; right: 20px; bottom: calc(88px + env(safe-area-inset-bottom)); width: min(300px, calc(100vw - 40px)); background: #fff; color: #333; border: 1px solid #e5e5e5; border-radius: var(--radius); box-shadow: 0 8px 32px #142c3e26; padding: 12px; }
      .widget.left .teaser { right: auto; left: 20px; }
      .teaser-close { position: absolute; top: 2px; right: 2px; width: 28px; height: 28px; border: 0; border-radius: var(--radius); background: transparent; color: #6d767b; font-size: 18px; line-height: 1; }
      .teaser-close:hover { background: #f0f2f3; }
      .teaser-body { cursor: pointer; padding-right: 18px; }
      .teaser-body p { margin: 0 0 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
      .teaser-body p:last-child { margin-bottom: 0; }
      .teaser-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      @keyframes cb-fade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes cb-slide { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
      @keyframes cb-pop { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: scale(1); } }
      @keyframes cb-bounce { 0% { opacity: 0; transform: translateY(24px); } 50% { opacity: 1; transform: translateY(-10px); } 72% { transform: translateY(4px); } 100% { opacity: 1; transform: none; } }
      .anim-fade { animation: cb-fade .5s ease both; }
      .anim-slide { animation: cb-slide .45s ease-out both; }
      .anim-pop { animation: cb-pop .45s cubic-bezier(.34, 1.56, .64, 1) both; }
      .anim-bounce { animation: cb-bounce .8s ease-out both; }
      @media (prefers-reduced-motion: reduce) { .anim-fade, .anim-slide, .anim-pop, .anim-bounce { animation: none; } }
      @media (max-width: 480px) {
        .teaser { right: 12px; width: min(300px, calc(100vw - 24px)); bottom: calc(76px + env(safe-area-inset-bottom)); }
        .widget.left .teaser { left: 12px; }
        .launcher { right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); width: 52px; height: 52px; }
        .panel { right: 12px; width: min(340px, calc(100vw - 24px)); bottom: calc(76px + env(safe-area-inset-bottom)); height: min(460px, calc(100vh - 96px)); height: min(460px, calc(100dvh - 96px - env(safe-area-inset-bottom))); }
        .widget.left .launcher, .widget.left .panel { left: 12px; }
      }
    </style>
      <div class="widget">
        <section class="panel" id="cb-panel" role="dialog" aria-modal="false" aria-labelledby="cb-title" hidden>
          <header class="header">
            <span class="avatar" aria-hidden="true">${avatarSVG}</span>
            <div class="heading"><h2 id="cb-title"></h2><p class="subtitle"></p></div>
            <button class="close" type="button" aria-label="チャットを閉じる">×</button>
          </header>
          <div class="conversation" role="region" aria-label="チャットの会話" tabindex="0">
            <div class="log" role="log" aria-label="会話履歴" aria-live="polite" aria-relevant="additions"></div>
            <div class="typing message-row bot" role="status" aria-live="polite" hidden>
              <span class="avatar" aria-hidden="true">${avatarSVG}</span>
              <p class="message"><span class="typing-label"></span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></p>
            </div>
            <div class="actions" role="group" aria-label="回答の選択肢"></div>
          </div>
          <footer class="footer">
            <div class="tools"><button class="tool back" type="button">ひとつ戻る</button><button class="tool restart" type="button">最初から</button></div>
            <div class="input-hint"><span>選択肢からお選びください</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M20 11a8 8 0 0 1-8 8H7l-4 3V11a8.5 8.5 0 1 1 17 0Z"/></svg></div>
            <p class="powered">powered by <span class="powered-name">くるみチャットボット</span></p>
          </footer>
        </section>
        <section class="teaser" role="region" aria-label="チャットのご案内" hidden>
          <button class="teaser-close" type="button" aria-label="ご案内を閉じる">×</button>
          <div class="teaser-body" role="button" tabindex="0"></div>
          <div class="teaser-actions"></div>
        </section>
        <button class="launcher" type="button" aria-controls="cb-panel" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l-4 3 1.5-6A8.5 8.5 0 1 1 20 11.5Z" transform="translate(1 -1) scale(.95)"/><path d="M7 9h10M7 13h6"/></svg>
        </button>
      </div>`;

    const get = selector => root.querySelector(selector);
    const widget = get('.widget');
    const launcher = get('.launcher');
    const panel = get('.panel');
    const conversation = get('.conversation');
    const log = get('.log');
    const actions = get('.actions');
    const typing = get('.typing');
    const back = get('.back');
    const close = get('.close');
    const restart = get('.restart');
    const teaser = get('.teaser');
    const teaserBody = get('.teaser-body');
    const teaserActions = get('.teaser-actions');
    const teaserClose = get('.teaser-close');
    let launcherLabel = '';

    function applyTheme(cfg) {
      for (const [key, value] of [['--primary', cfg.primaryColor], ['--ink', cfg.primaryTextColor], ['--accent', cfg.accentColor]]) {
        if (typeof value === 'string' && CSS.supports('color', value)) widget.style.setProperty(key, value);
      }
      widget.classList.toggle('left', cfg.position === 'left');
      widget.classList.toggle('round', cfg.launcherShape === 'round');
      get('h2').textContent = cfg.title;
      get('.subtitle').textContent = cfg.subtitle || '';
      get('.subtitle').hidden = !cfg.subtitle;
      launcherLabel = cfg.launcherLabel;
      launcher.setAttribute('aria-label', panel.hidden ? launcherLabel : 'チャットを閉じる');
    }
    applyTheme(CONFIG);
    for (const key of ['pc', 'tablet', 'mobile']) if (devices[key] === false) widget.classList.add('hide-' + key);

    const textsFor = node => (Array.isArray(node.message) ? node.message : [node.message]);
    const replyDelay = bubble => (options.instant
      ? 0
      : Math.min(typingSettings.maxDelay, typingSettings.minDelay + Array.from(plain(bubble)).length * typingSettings.perCharacter));

    let path = [{ id: CONFIG.start, delivered: 0 }];
    let visits = 1;
    let started = false;
    let busy = false;
    let replyTimer = null;
    let replyGeneration = 0;
    const currentStep = () => path[path.length - 1];
    const current = () => nodes[currentStep().id];
    const scrollToEnd = () => { conversation.scrollTop = conversation.scrollHeight; };

    function fillBubble(el, bubble) {
      if (typeof bubble === 'string') { el.textContent = bubble; return; }
      for (const run of bubble) {
        const r = typeof run === 'string' ? { t: run } : run;
        let node;
        if (r.u) {
          const href = safeURL(r.u);
          node = document.createElement('a');
          node.className = 'rich-link';
          node.href = href;
          node.target = '_blank';
          node.rel = 'noopener noreferrer';
          node.title = '新しいタブで開きます';
        } else {
          node = document.createElement('span');
        }
        node.textContent = r.t;
        if (r.b) node.classList.add('rb');
        if (r.s === 'small' || r.s === 'large') node.classList.add('rs-' + r.s);
        el.append(node);
      }
    }

    function message(text, user = false) {
      const row = document.createElement('div');
      row.className = 'message-row ' + (user ? 'user' : 'bot');
      if (!user) {
        row.classList.toggle('continuation', Boolean(log.lastElementChild && log.lastElementChild.classList.contains('bot')));
        const avatar = document.createElement('span');
        avatar.className = 'avatar';
        avatar.setAttribute('aria-hidden', 'true');
        avatar.innerHTML = avatarSVG;
        row.append(avatar);
      }
      const item = document.createElement('p');
      item.className = 'message' + (user ? ' user' : '');
      fillBubble(item, text);
      row.append(item);
      log.append(row);
    }

    function cancelReply() {
      if (replyTimer !== null) clearTimeout(replyTimer);
      replyTimer = null;
      replyGeneration += 1;
      busy = false;
      typing.hidden = true;
      get('.typing-label').textContent = '';
      actions.setAttribute('aria-busy', 'false');
    }

    function reply(focusAfter = false) {
      cancelReply();
      busy = true;
      const generation = replyGeneration;
      const step = currentStep();
      const texts = textsFor(current());
      actions.replaceChildren();
      actions.setAttribute('aria-busy', 'true');
      back.disabled = path.length === 1;
      function nextMessage() {
        if (step.delivered >= texts.length) {
          busy = false;
          typing.hidden = true;
          get('.typing-label').textContent = '';
          actions.setAttribute('aria-busy', 'false');
          drawActions(focusAfter && !panel.hidden && root.activeElement === conversation);
          scrollToEnd();
          return;
        }
        const text = texts[step.delivered];
        typing.classList.toggle('continuation', Boolean(log.lastElementChild && log.lastElementChild.classList.contains('bot')));
        typing.hidden = false;
        get('.typing-label').textContent = '入力中…';
        scrollToEnd();
        replyTimer = setTimeout(() => {
          replyTimer = null;
          if (generation !== replyGeneration || !host.isConnected) return;
          typing.hidden = true;
          message(text);
          step.delivered += 1;
          nextMessage();
        }, replyDelay(text));
      }
      nextMessage();
    }

    function drawActions(focus = false) {
      actions.replaceChildren();
      const node = current();
      const limited = visits >= MAX_VISITS;
      if (!limited) {
        for (const choice of node.choices || []) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'choice';
          button.textContent = choice.label;
          button.addEventListener('click', () => {
            if (busy || node !== current() || !button.isConnected || visits >= MAX_VISITS) return;
            visits += 1;
            path.push({ id: choice.next, answer: choice.label, delivered: 0 });
            message(choice.label, true);
            conversation.focus({ preventScroll: true });
            reply(true);
          });
          actions.append(button);
        }
      }
      if (limited) {
        const end = document.createElement('p');
        end.className = 'end';
        end.textContent = '会話が長くなったため、これ以上は進めません。「最初から」で再開してください。';
        actions.append(end);
      } else if (!actions.childElementCount) {
        const end = document.createElement('p');
        end.className = 'end';
        end.textContent = path.length === 1
          ? '「最初から」で再度ご確認いただけます。'
          : 'ほかの項目は「ひとつ戻る」からご確認いただけます。';
        actions.append(end);
      }
      back.disabled = path.length === 1;
      if (focus) (actions.querySelector('button, a') || restart).focus({ preventScroll: true });
    }

    function redraw() {
      cancelReply();
      log.replaceChildren();
      for (const step of path) {
        if (step.answer !== undefined) message(step.answer, true);
        for (const text of textsFor(nodes[step.id]).slice(0, step.delivered)) message(text);
      }
      drawActions(true);
      scrollToEnd();
    }

    function setOpen(open) {
      if (open) dismissTeaser();
      panel.hidden = !open;
      launcher.setAttribute('aria-expanded', String(open));
      launcher.setAttribute('aria-label', open ? 'チャットを閉じる' : launcherLabel);
      if (open) {
        if (!started) { started = true; reply(); }
        close.focus({ preventScroll: true });
        scrollToEnd();
      } else {
        launcher.focus({ preventScroll: true });
      }
    }

    const seconds = value => (options.instant ? 0 : value * 1000);
    const timers = [];
    let teaserDismissed = false;

    function animate(el, name) {
      el.classList.remove('anim-fade', 'anim-slide', 'anim-pop', 'anim-bounce');
      if (name !== 'none') { void el.offsetWidth; el.classList.add('anim-' + name); }
    }

    function dismissTeaser() {
      teaserDismissed = true;
      teaser.hidden = true;
    }

    function showTeaser() {
      if (teaserDismissed || !panel.hidden || !host.isConnected) return;
      const node = nodes[CONFIG.start];
      teaserBody.replaceChildren();
      teaserActions.replaceChildren();
      for (const text of textsFor(node)) {
        const p = document.createElement('p');
        fillBubble(p, text);
        teaserBody.append(p);
      }
      for (const choice of node.choices || []) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'choice';
        button.textContent = choice.label;
        button.addEventListener('click', () => openFromTeaser(choice));
        teaserActions.append(button);
      }
      teaser.hidden = false;
      animate(teaser, appearance.teaserAnimation);
    }

    function openFromTeaser(choice) {
      dismissTeaser();
      if (!started) {
        started = true;
        const step = path[0];
        const texts = textsFor(nodes[step.id]);
        step.delivered = texts.length;
        for (const text of texts) message(text);
      }
      setOpen(true);
      if (choice && visits < MAX_VISITS) {
        visits += 1;
        path.push({ id: choice.next, answer: choice.label, delivered: 0 });
        message(choice.label, true);
        conversation.focus({ preventScroll: true });
        reply(true);
      } else {
        drawActions(false);
        scrollToEnd();
      }
    }

    teaserBody.addEventListener('click', event => {
      if (event.target.closest && event.target.closest('a')) return;
      openFromTeaser(null);
    });
    teaserBody.addEventListener('keydown', event => {
      if (event.target !== teaserBody) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openFromTeaser(null); }
    });
    teaserClose.addEventListener('click', () => {
      dismissTeaser();
      launcher.focus({ preventScroll: true });
    });

    launcher.addEventListener('click', () => setOpen(panel.hidden));
    close.addEventListener('click', () => setOpen(false));
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); setOpen(false); }
      else if (event.key === 'Escape' && !teaser.hidden) { event.preventDefault(); dismissTeaser(); launcher.focus({ preventScroll: true }); }
    });
    back.addEventListener('click', () => {
      if (path.length > 1) {
        path.pop();
        const step = currentStep();
        step.delivered = textsFor(nodes[step.id]).length;
        redraw();
      }
    });
    restart.addEventListener('click', () => {
      cancelReply();
      path = [{ id: CONFIG.start, delivered: 0 }];
      visits = 1;
      log.replaceChildren();
      conversation.focus({ preventScroll: true });
      reply(true);
    });

    document.body.append(host);
    if (options.open) {
      setOpen(true);
    } else {
      animate(launcher, appearance.launcherAnimation);
      if (appearance.teaserEnabled) {
        timers.push(setTimeout(showTeaser, seconds(appearance.teaserDelay)));
      }
    }

    return {
      open: () => setOpen(true),
      isOpen: () => !panel.hidden,
      updateTheme: applyTheme,
      destroy() {
        cancelReply();
        timers.forEach(clearTimeout);
        host.remove();
      }
    };
  }

  /* =========================================================================
   * 3. 体験デモの状態管理 & ライブ設定反映
   * ========================================================================= */
  const DEMO_NODES = {
    welcome: {
      message: ['何を知りたいですか？'],
      choices: [
        { label: 'どんな仕組みで動く？', next: 'how' },
        { label: '設置はむずかしい？', next: 'install' },
        { label: 'セキュリティとプライバシー', next: 'privacy' },
        { label: 'できること・できないこと', next: 'scope' }
      ]
    },
    how: {
      message: ['選んだ項目に応じて、登録した回答を表示します。'],
      choices: [
        { label: '設置はむずかしい？', next: 'install' },
        { label: '返信の待ち時間は変えられる？', next: 'typing' }
      ]
    },
    typing: {
      message: ['文字数に応じて待ち時間を設定できます。デモでは「待ち時間省略」も選べます。'],
      choices: [
        { label: '設置手順を見る', next: 'install' }
      ]
    },
    install: {
      message: ['拡張機能で会話を作り、出力したコードを </body> の直前に貼ります。'],
      choices: [
        { label: 'WordPressなどのCMSでも使える？', next: 'cms' },
        { label: '既存サイトのデザインが崩れない？', next: 'shadow' }
      ]
    },
    cms: {
      message: ['スクリプトを貼れるCMSに対応します。インラインスクリプトを制限するサイトはCSPの調整が必要です。'],
      choices: []
    },
    shadow: {
      message: ['Shadow DOMでサイトとチャットのスタイルを分離します。'],
      choices: []
    },
    privacy: {
      message: ['会話はブラウザのメモリにだけ残り、ページを再読み込みすると消えます。'],
      choices: [
        { label: '作成データのバックアップは？', next: 'backup' }
      ]
    },
    backup: {
      message: ['プロジェクトは個別または一括でJSONに書き出せます。'],
      choices: []
    },
    scope: {
      message: ['FAQや料金を案内できます。有人対応や自由入力は対象外です。'],
      choices: [
        { label: 'どんな仕組みで動く？', next: 'how' }
      ]
    }
  };

  const DEFAULT_STATE = {
    title: 'くるみ案内チャット',
    subtitle: '使い方と仕様',
    launcherLabel: 'チャットで質問する',
    primaryColor: '#00a2dc',
    primaryTextColor: '#ffffff',
    accentColor: '#f3f3f2',
    position: 'right',
    teaserEnabled: true,
    instant: false
  };

  let state = { ...DEFAULT_STATE };
  let activeWidget = null;

  function buildConfigFromState() {
    return {
      title: state.title.trim() || 'ご案内チャット',
      subtitle: state.subtitle.trim(),
      launcherLabel: state.launcherLabel,
      primaryColor: state.primaryColor,
      primaryTextColor: state.primaryTextColor,
      accentColor: state.accentColor,
      position: state.position,
      typing: { minDelay: 650, perCharacter: 28, maxDelay: 3200 },
      appearance: {
        launcherDelay: 0,
        launcherAnimation: 'pop',
        teaserEnabled: state.teaserEnabled,
        teaserDelay: 4,
        teaserAnimation: 'slide',
        launcherDevices: { pc: true, tablet: true, mobile: true }
      },
      start: 'welcome',
      nodes: DEMO_NODES
    };
  }

  function renderCodePreview() {
    const codeEl = document.getElementById('live-config-preview');
    if (!codeEl) return;
    const cfg = buildConfigFromState();
    const previewConfig = {
      title: cfg.title,
      subtitle: cfg.subtitle,
      primaryColor: cfg.primaryColor,
      primaryTextColor: cfg.primaryTextColor,
      accentColor: cfg.accentColor,
      position: cfg.position,
      typing: cfg.typing,
      appearance: {
        teaserEnabled: cfg.appearance.teaserEnabled
      },
      start: 'node_001',
      nodes: {
        node_001: {
          message: ['どのようなことをお知りになりたいですか？'],
          choices: [{ label: '料金について', next: 'node_002' }]
        },
        node_002: {
          message: ['サーバー・AI API不要でご利用いただけます。']
        }
      }
    };
    const json = JSON.stringify(previewConfig, null, 2).replace(/</g, '\\u003C');
    codeEl.textContent =
`<!-- くるみチャットボット埋め込みソース（イメージ） -->
<script>
(() => {
  'use strict';
  const CONFIG = ${json.replace(/\n/g, '\n  ')};
  /* ここに共通ランタイム（createChatbot）が同梱されます */
  createChatbot(CONFIG);
})();
</script>`;
  }

  function mountWidget(openImmediately = false) {
    if (activeWidget) {
      activeWidget.destroy();
      activeWidget = null;
    }
    activeWidget = createChatbot(buildConfigFromState(), {
      instant: state.instant,
      open: openImmediately
    });
  }

  function syncTheme() {
    renderCodePreview();
    if (activeWidget) {
      activeWidget.updateTheme(buildConfigFromState());
    }
  }

  // Controls wiring
  const titleInput = document.getElementById('demo-title');
  const subtitleInput = document.getElementById('demo-subtitle');
  const swatchButtons = document.querySelectorAll('.swatch');
  const posButtons = document.querySelectorAll('[data-pos]');
  const teaserButtons = document.querySelectorAll('[data-teaser]');
  const speedButtons = document.querySelectorAll('[data-instant]');
  const resetButton = document.getElementById('demo-reset-btn');
  const copyButton = document.getElementById('copy-sample-btn');

  if (titleInput) {
    titleInput.addEventListener('input', () => {
      state.title = titleInput.value;
      syncTheme();
    });
  }

  if (subtitleInput) {
    subtitleInput.addEventListener('input', () => {
      state.subtitle = subtitleInput.value;
      syncTheme();
    });
  }

  swatchButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      swatchButtons.forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.primaryColor = btn.dataset.color || '#00a2dc';
      state.primaryTextColor = btn.dataset.text || '#ffffff';
      syncTheme();
    });
  });

  function setupSegmented(buttons, onSelect) {
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        buttons.forEach(b => {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        onSelect(btn);
      });
    });
  }

  setupSegmented(posButtons, btn => {
    state.position = btn.dataset.pos === 'left' ? 'left' : 'right';
    syncTheme();
  });

  setupSegmented(teaserButtons, btn => {
    const nextTeaser = btn.dataset.teaser === 'true';
    if (state.teaserEnabled !== nextTeaser) {
      const wasOpen = activeWidget ? activeWidget.isOpen() : false;
      state.teaserEnabled = nextTeaser;
      renderCodePreview();
      mountWidget(wasOpen);
    }
  });

  setupSegmented(speedButtons, btn => {
    const nextInstant = btn.dataset.instant === 'true';
    if (state.instant !== nextInstant) {
      const wasOpen = activeWidget ? activeWidget.isOpen() : false;
      state.instant = nextInstant;
      mountWidget(wasOpen);
    }
  });

  if (resetButton) {
    resetButton.addEventListener('click', () => {
      state = { ...DEFAULT_STATE };
      if (titleInput) titleInput.value = state.title;
      if (subtitleInput) subtitleInput.value = state.subtitle;
      swatchButtons.forEach(b => {
        b.classList.toggle('is-active', b.dataset.color === state.primaryColor);
      });
      posButtons.forEach(b => {
        const active = b.dataset.pos === state.position;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      teaserButtons.forEach(b => {
        const active = (b.dataset.teaser === 'true') === state.teaserEnabled;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      speedButtons.forEach(b => {
        const active = (b.dataset.instant === 'true') === state.instant;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderCodePreview();
      mountWidget(false);
    });
  }

  if (copyButton) {
    copyButton.addEventListener('click', async () => {
      const codeEl = document.getElementById('live-config-preview');
      if (!codeEl) return;
      try {
        await navigator.clipboard.writeText(codeEl.textContent || '');
        copyButton.textContent = 'コピーしました！';
      } catch {
        copyButton.textContent = '手動で選択してください';
      }
      setTimeout(() => {
        copyButton.textContent = 'サンプルをコピー';
      }, 2000);
    });
  }

  document.querySelectorAll('[data-open-live-bot]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!activeWidget) mountWidget(true);
      else activeWidget.open();
    });
  });

  renderCodePreview();
  mountWidget(false);
})();
