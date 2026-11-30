// Chronozóna – herní logika: nájemníci, ekonomika, scénář, události, UI dialogy.
'use strict';
(function (CZ) {
  const $ = (s) => document.querySelector(s);
  const fmt = CZ.fmt;
  const SAVE_KEY = 'chronozona_save_v1';
  const MONTHS = 6, WEEKS = 4;
  const JOB_ENERGY = 30;

  // ---------- Nájemníci (nájmy podle zadání) ----------
  const TENANTS = {
    rg:     { name: 'RG studio', rent: 10000, money: 12000, biz: 'Robin – svařování, studio a noční party' },
    zdena:  { name: 'Zdena servis',    rent: 7000,  money: 15000, biz: 'autoservis' },
    bagry:  { name: 'Bagry Moravia',   rent: 20000, money: 60000, biz: 'bagry, jenom bagry' },
    lopuch: { name: 'Lopuch',          rent: 15000, money: 9000,  biz: 'bylinková čajovna' },
    svata:  { name: 'Svaťa',           rent: 8000,  money: 14000, biz: 'výkup (hlavně kradeného)' },
    lado:   { name: 'Laďo Mahdal',     rent: 8000,  money: 16000, biz: 'montáže – střídá to, v pohodě' },
    fukes:  { name: 'Vyjebanec Fukes', rent: 12000, money: 11000, biz: 'dřevo a podvody' },
  };
  CZ.TENANTS = TENANTS;

  // Vzhled postav (barvy RGB 0–1)
  const H = CZ.hex;
  CZ.LOOKS = {
    rg:     { skin: H('#e3b48c'), shirt: H('#141414'), pants: H('#1c1c1c'), shoes: H('#4fb3ea'), hat: 'hair', hair: H('#9a8450'), beard: H('#8a6a40') },
    zdena:  { skin: H('#e8bf9a'), shirt: H('#2a4f9a'), pants: H('#284a90'), shoes: H('#222'), hat: 'hair', hair: H('#9a9a9a') },
    bagry:  { skin: H('#d9a67e'), shirt: H('#4a4a4a'), pants: H('#333'), shoes: H('#5a3a1a'), hat: 'helmet', hatCol: H('#f2c21a'), vest: H('#d8ef1f'), scale: 1.12 },
    lopuch: { skin: H('#efc7a5'), shirt: H('#4f8a3a'), pants: H('#6b4a2e'), shoes: H('#3b2a1a'), hat: 'cap', hatCol: H('#d8c27a') },
    svata:  { skin: H('#dcae86'), shirt: H('#6b4a2b'), pants: H('#3b4f7a'), shoes: H('#222'), hat: 'hair', hair: H('#1c1c1c'), beard: H('#2a2a2a') },
    lado:   { skin: H('#e2b18a'), shirt: H('#b03030'), pants: H('#3b4f7a'), shoes: H('#4a3220'), hat: 'hair', hair: H('#6a6a6a'), beard: H('#7a7a7a') },
    fukes:  { skin: H('#d8a882'), shirt: H('#5b6b3a'), pants: H('#3d3a34'), shoes: H('#2a2a2a'), hat: 'cap', hatCol: H('#a8322a'), beard: H('#4a3a2a') },
    ondra:  { skin: H('#e8bd98'), shirt: H('#ececec'), pants: H('#2b3a5a'), shoes: H('#eee'), hat: 'hair', hair: H('#3a2a1c'), glasses: H('#111') },
    maro:   { skin: H('#dcad86'), shirt: H('#1d1d1d'), pants: H('#3b3b3b'), shoes: H('#c0392b'), beard: H('#3a2a1a'), hat: 'hair', hair: H('#e0c060') },
    kika:   { skin: H('#f0c9a8'), shirt: H('#e26aa8'), pants: H('#2a2a3a'), shoes: H('#fff'), scale: 0.93, hat: 'long', hair: H('#3a2418') },
    stana:  { skin: H('#e6b892'), shirt: H('#3f8fd0'), pants: H('#2f3f5f'), shoes: H('#eee'), hat: 'hair', hair: H('#9a8450') },
    chromek:{ skin: H('#e4b590'), shirt: H('#2e6b3a'), pants: H('#222'), shoes: H('#fafafa'), hat: 'cap', hatCol: H('#111'), beard: H('#5a4030') },
    macicek:{ skin: H('#ebc29c'), shirt: H('#d35400'), pants: H('#34495e'), shoes: H('#7a4a20'), hat: 'hair', hair: H('#141010') },
    jarek:  { skin: H('#e0b089'), shirt: H('#34495e'), pants: H('#2c3e50'), shoes: H('#ddd'), hat: 'hair', hair: H('#e0c060'), beard: H('#b89a50') },
    natka:  { skin: H('#f2cfae'), shirt: H('#f1c40f'), pants: H('#5d4a8a'), shoes: H('#fff'), scale: 0.92, hat: 'long', hair: H('#3a2418') },
    sedo:   { skin: H('#dcae86'), shirt: H('#7f8c8d'), pants: H('#3e4a2e'), shoes: H('#3a2a1a'), hatCol: H('#556b2f'), hat: 'hair', hair: H('#c0501f'), beard: H('#b04a22') },
    tajny:  { skin: H('#c9a080'), shirt: H('#0d0d0d'), pants: H('#0d0d0d'), shoes: H('#000'), hat: 'hood', hatCol: H('#000'), glasses: H('#000') },
    majitel:{ skin: H('#eac3a0'), shirt: H('#232323'), pants: H('#232323'), shoes: H('#111'), hat: 'hair', hair: H('#e8e8e8'), scale: 1.05 },
  };

  // ---------- Stav ----------
  let S = null;
  function newState() {
    const t = {};
    for (const k in TENANTS) t[k] = { money: TENANTS[k].money, rent: TENANTS[k].rent, status: 'ok', debt: 0, wasted: 0, earned: 0 };
    return {
      v: 1, month: 1, week: 1, phase: 'day', energy: 100, heat: 0, discoBan: 0, fridge: 0,
      done: {}, svataWeek: 0, tenants: t, pending: [], flags: {}, usedEvents: [], news: [], lateMonths: 0,
      excavatorGold: false, over: false, totals: { jobs: 0, discos: 0, busts: 0 },
    };
  }
  CZ.Game = {
    get S() { return S; },
    newGame() { S = newState(); save(); },
    demo() { S = newState(); },
    load() { try { const j = localStorage.getItem(SAVE_KEY); if (!j) return false; const s = JSON.parse(j); if (s.v !== 1) return false; S = s; return true; } catch (e) { return false; } },
    hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } },
  };
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* bez úložiště hra jede dál */ } }
  CZ.Game.save = save;
  const me = () => S.tenants.rg;
  function addMoney(k, v) { const t = S.tenants[k]; t.money += v; if (v > 0) t.earned += v; else t.wasted -= v; }
  CZ.Game.addMoney = addMoney;
  function news(text, tag) { S.news.unshift({ m: S.month, w: S.week, text, tag: tag || '' }); S.news = S.news.slice(0, 60); CZ.UI.ticker(text); }
  const kom = (key, prio = 3) => CZ.Kom && CZ.Kom.line(key, prio);

  // ---------- UI: modály, toasty ----------
  const UI = CZ.UI = {
    queue: [], open: false,
    modal(o) {
      return new Promise((res) => { UI.queue.push({ o, res }); if (!UI.open) UI._next(); });
    },
    _next() {
      const it = UI.queue.shift();
      if (!it) { UI.open = false; $('#modal').classList.add('hidden'); CZ.paused = false; return; }
      UI.open = true; CZ.paused = true;
      const { o, res } = it;
      $('#modalTitle').innerHTML = o.title || '';
      $('#modalBody').innerHTML = o.html || '';
      const bt = $('#modalBtns'); bt.innerHTML = '';
      (o.buttons || [{ t: 'OK' }]).forEach((b, i) => {
        const e = document.createElement('button'); e.className = 'btn ' + (b.cls || ''); e.innerHTML = b.t;
        if (b.disabled) e.disabled = true;
        e.onclick = () => { CZ.Audio.click(); res(i); UI._next(); };
        bt.appendChild(e);
      });
      $('#modal').classList.remove('hidden');
      $('#modal').className = 'modal ' + (o.cls || '');
    },
    toast(text, kind) {
      const e = document.createElement('div'); e.className = 'toast ' + (kind || ''); e.innerHTML = text;
      $('#toasts').appendChild(e); setTimeout(() => e.classList.add('out'), 2600); setTimeout(() => e.remove(), 3200);
    },
    ticker(text) { const t = $('#tickerText'); if (!t) return; t.textContent = '📰 ' + text; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; },
    money(delta) {
      if (!delta) return;
      UI.toast((delta > 0 ? '+' : '') + fmt(delta), delta > 0 ? 'good' : 'bad');
      CZ.Audio[delta > 0 ? 'cash' : 'fail']();
    },
  };

  // ---------- Scénář: pevné zlomy v příběhu (měsíc, týden) ----------
  const SCRIPT = [
    { m: 1, w: 2, run() { news('Lopuch otevřel bylinkovou čajovnu. Za týden prodal dva čaje. Jeden vypil sám.', 'lopuch'); } },
    { m: 1, w: 3, run() { addMoney('bagry', -18000); news('Bagry Moravia koupily bagru LED podsvícení podvozku a reproduktory. −18 000 Kč. „Aby bylo vidět, kdo tu maká.“', 'bagry'); } },
    { m: 1, w: 4, run() { addMoney('fukes', -3000); news('Fukes prodal sousedovi „metr“ dřeva. Měl šedesát centimetrů. Soused chce peníze zpátky. −3 000 Kč.', 'fukes'); } },
    { m: 2, w: 2, run() {
      S.tenants.lopuch.status = 'gone'; CZ.Main && CZ.Main.npcLeave('lopuch'); kom('lopuchLeaves');
      news('LOPUCH ODCHÁZÍ! Nechal po sobě klíče, kaktus a dluh na nájmu. Odjel stopem se slepicí.', 'lopuch big');
      return { title: '🎒 Lopuch to zabalil', html: '<p>Ráno našel majitel na dveřích skleníku cedulku:</p><blockquote>„Jdu hledat sám sebe. Kdo najde mojí slepici, je jeho.“</blockquote><p>Lopuch vydržel <b>přesně 6 týdnů</b>. První vyřazený z Chronozóny.</p>' };
    } },
    { m: 2, w: 3, run() {
      addMoney('bagry', -35000); S.excavatorGold = true; kom('goldBagr');
      news('Bagry Moravia nechaly pozlatit bagr. ZLATÝ BAGR. −35 000 Kč. Kope stejně, ale „s respektem“.', 'bagry big');
      return { title: '🟡 ZLATÝ BAGR', html: '<p>Bagry Moravia vyjely ráno ze dvora s <b>pozlaceným bagrem</b>. Stál 35 000 Kč.</p><p>Na otázku proč odpověděli: <i>„Protože můžeme.“</i></p><p>Na účtu jim zbývá ' + fmt(S.tenants.bagry.money) + '. Nájem mají 20 000 měsíčně.</p>' };
    } },
    { m: 3, w: 1, run() { addMoney('lado', 6000); news('Laďo Mahdal prodal kamion dřeva do Rakouska. +6 000 Kč. Laďo je v pohodě.', 'lado'); } },
    { m: 3, w: 3, run() {
      S.tenants.fukes.status = 'burning'; addMoney('fukes', -25000); kom('fire', 4);
      news('🔥 FUKES HOŘÍ! Sušil mokré dřevo benzínem, aby ho mohl prodat jako suché. Dílna v plamenech!', 'fukes big');
      CZ.Audio.siren();
      return { title: '🔥 VYJEBANEC FUKES VYHOŘEL', cls: 'fire', html: '<p>V 6:12 ráno se z Fukesovy dílny ozval výbuch. Svědci uvádějí, že <b>„sušil dřevo benzínem“</b>, aby ho mohl prodat jako suché.</p><p>Hasiči přijeli za 9 minut. Fukes mezitím stihl natočit TikTok.</p><p><b>Škoda: 25 000 Kč.</b> Pojištění: <i>„jaký pojištění?“</i></p>' };
    } },
    { m: 3, w: 4, run() { S.tenants.fukes.status = 'burned'; news('Fukesova dílna dohořela. Shořelo i dřevo, které už třikrát prodal. Fukes spí v dodávce.', 'fukes'); } },
    { m: 4, w: 1, run() {
      for (const k in S.tenants) S.tenants[k].rent = Math.round(S.tenants[k].rent * 1.15 / 100) * 100;
      kom('rentUp');
      news('Majitel areálu zdražuje nájmy o 15 %. „Inflace, pánové. A nová kapota na Mercedes.“', 'majitel big');
      return { title: '📈 ZDRAŽOVÁNÍ', html: '<p>Majitel areálu svolal všechny nájemníky na dvůr:</p><blockquote>„Od tohohle měsíce +15 %. Kdo se nevejde, ať se vejde jinam.“</blockquote><p>Tvůj nový nájem: <b>' + fmt(me().rent) + '</b> měsíčně.</p>' };
    } },
    { m: 4, w: 2, run() { addMoney('bagry', -40000); news('Bagry Moravia na teambuildingu v Dubaji. Celý týden bagrovali písek na pláži. −40 000 Kč.', 'bagry big'); } },
    { m: 4, w: 4, run() {
      S.tenants.fukes.status = 'evicted'; CZ.Main && CZ.Main.npcLeave('fukes'); kom('fukesOut');
      news('FUKES VYSTĚHOVÁN. Odvezl si pilu, ohořelý metr a seznam lidí, které ošidil. Druhý vyřazený. Dřevo po něm přebírá Laďo.', 'fukes big');
      return { title: '🚪 Konec Vyjebance Fukese', html: '<p>Majitel vyměnil zámky. Fukes se ho ještě pokusil <b>prodat sousedovi jako nový</b>.</p><p>Odjíždí v dodávce plné „suchého“ dřeva. Jeho sklad dřeva přebírá Laďo Mahdal. V pohodě. Chronozóna ztrácí dalšího nájemníka.</p>' };
    } },
    { m: 5, w: 2, run() { addMoney('svata', 4000); news('Svaťa vykoupil vagon šrotu. Byl to vagon Českých drah. Ještě jel. +4 000 Kč (a vyšetřování).', 'svata'); } },
    { m: 5, w: 3, run() { addMoney('bagry', 30000); news('Bagry Moravia prodaly jeden bagr, aby zaplatily nájem. Ten zlatý si nechaly. +30 000 Kč.', 'bagry'); } },
    { m: 6, w: 2, run() { addMoney('zdena', 5000); news('Zdena servis získal zakázku na celou hasičskou flotilu. Hasiči si pamatují Fukese.', 'zdena'); } },
  ];

  // Okolní drby každý týden
  const GOSSIP = {
    bagry: ['Bagry Moravia vyhrabaly kabel od internetu celé vesnice. „Myslely jsme, že je to kořen.“', 'Bagry si objednaly sushi do bagru. Bagrem.', 'Šéf Bagrů koupil tři stejné řetězy. „Na každý den jeden.“', 'Bagry Moravia vykopaly díru, pak ji zasypaly a fakturovaly obojí.'],
    zdena: ['Zdena servis opravil auto za 40 minut. Zákazník brečel štěstím.', 'Zdena vyměnil olej, brzdy a názor jednoho zákazníka na elektromobily.', 'U Zdeny se tvoří fronta. Zdena si to užívá.'],
    lopuch: ['Lopuch zalévá kaktus čajem. Kaktus vypadá nervózně.', 'Lopuch prodal čaj z kopřiv. Zákazník se vrátil s vyrážkou.', 'Lopuch meditoval 6 hodin. Pak zjistil, že je pondělí.'],
    svata: ['Ze hřbitova zmizely mosazné vázy. Svaťa má ve výkupu nové mosazné vázy. Náhoda.', 'Svaťa prodal Bagrům „originál“ díl na bagr. Ten díl byl z jejich vlastního bagru.', 'Zdenovi zmizely ze servisu tři kola. Svaťa nabízí tři kola. Stejný rozměr.', 'Svaťa ukradl Laďovi dodávku. Laďo byl zrovna na montáži. Vrátil ji, protože neměla benzín.', 'Svaťa tvrdí, že nic nekrade. Jen věci „najde dřív, než je někdo ztratí“.'],
    lado: ['Laďo Mahdal odjel na montáž do Německa. Vrátí se, až se vrátí. V pohodě.', 'Laďo se vrátil z montáže, vyspal se a odjel na další. Střídá to.', 'Laďo Mahdal v klidu nařezal dřevo. Nic se nestalo. Laďo je v pohodě.', 'Laďo pije kafe a dívá se, jak ostatní panikaří.', 'Laďo dal sousedovi dřevo na zimu. Soused mu dal slivovici. Fér.'],
    fukes: ['Fukes prodal babičce z vesnice kubík dřeva. Doma zjistila, že je to půl kubíku a jeden pařez.', 'Fukes zalévá dřevo, aby víc vážilo. Prý „přírodní váha“.', 'Fukes prodal stejnou fůru dřeva třem lidem. Dovezl ji nikomu.', 'Fukes si půjčil peníze od Svati. Svaťa si za ně vzal Fukesovu pilu.', 'Fukes tvrdí, že jeho metr má sto centimetrů. Má osmdesát. Měřil to Zdena.'],
  };

  // ---------- Události s volbou pro hráče ----------
  const EVENTS = [
    { id: 'svataTheft', title: '🕵️ Zmizela svářečka', html: '<p>Ráno chybí v RG studiu svářečka. Svaťa má ve výkupu na prodej svářečku. Stejnou. S nálepkou RG.</p>',
      choices: [
        { t: 'Koupit si ji zpátky (2 000)', run() { addMoney('rg', -2000); addMoney('svata', 2000); return 'Svaťa: „Pro tebe sleva, kámo.“ Svářečka je zpátky. Za tvoje vlastní peníze.'; } },
        { t: 'Poslat na něj Šeďu se psy', run() { addMoney('svata', -1500); return 'Šeďo přišel se třemi psy. Svaťa vrátil svářečku, dvě prodlužky a omluvu, kterou taky někde ukradl. Svaťa −1 500 Kč.'; } },
      ] },
    { id: 'macicekLie', title: '🤥 Jan Macíček má kšeft', html: '<p>Jan Macíček:</p><blockquote>„Dej mi 3 000, mám kamaráda v Praze, prodá ti repráky za polovic. Fakt. Přísahám na babičku.“</blockquote>',
      choices: [
        { t: 'Dát mu 3 000', run() { addMoney('rg', -3000); return 'Kamarád v Praze neexistuje. Repráky taky ne. Macíček je prý „taky v šoku“.'; } },
        { t: 'Nevěřit mu', run() { return 'Macíček se urazil a za hodinu vyprávěl celé vesnici, že mu dlužíš deset tisíc.'; } },
      ] },
    { id: 'loanBagry', title: '🤝 Bagry chtějí půjčit', html: '<p>Šéf Bagry Moravia přijde se zlatým řetězem kolem krku:</p><blockquote>„Hele, půjč 5 000. Vrátíme po zakázce. Čestný bagrový.“</blockquote>',
      choices: [
        { t: 'Půjčit 5 000', run() { addMoney('rg', -5000); addMoney('bagry', 5000); S.pending.push({ at: absWeek() + 3, k: 'bagryLoan' }); return 'Bagry si vzaly prachy a hned objednaly sushi.'; } },
        { t: 'Nepůjčit', run() { S.flags.bagryAngry = 1; S.energy = Math.max(0, S.energy - 15); return 'Bagry se urazily a v noci ti zasypaly vjezd hlínou. Ráno kopeš. −15 energie.'; } },
      ] },
    { id: 'gasBomb', title: '💣 Fukes potřebuje pomoct', cond: () => S.tenants.fukes.status === 'ok', html: '<p>Fukes:</p><blockquote>„Podrž mi tu plynovou bombu, já si jen zatopím v kamnech. Nic se nestane, vole.“</blockquote>',
      choices: [
        { t: 'Podržet', run() { addMoney('rg', 1500); return Math.random() < .5 ? 'Přežil jsi! Fukes ti dal 1 500 Kč za odvahu.' : 'Obočí je pryč. Fukes ti dal 1 500 Kč odškodné. Obočí pořád pryč.'; } },
        { t: 'Utéct', run() { return 'Za pět minut to bouchlo. Fukes je v pořádku, jen nemá vlasy a dveře.'; } },
      ] },
    { id: 'leather', title: '🧥 Chlap v koženém kabátě', html: '<p>Za benzínkou na tebe kývne chlap v koženém kabátě:</p><blockquote>„Prémiový bonbóny na diskotéku. 3 000. Lidi budou platit dvojnásob.“</blockquote>',
      choices: [
        { t: 'Koupit (3 000)', run() { addMoney('rg', -3000); S.flags.premium = 1; S.heat = Math.min(100, S.heat + 10); return 'Příští diskotéka: bonbóny za vyšší cenu. Ale fízlové čenichají víc.'; } },
        { t: 'Odmítnout', run() { return 'Chlap odešel. Když si sundal brýle, byl to Svaťa.'; } },
      ] },
    { id: 'hygiena', title: '🧪 Kontrola z hygieny', html: '<p>Hygiena ohlásila kontrolu RG studia. Na zemi je od včerejška konfety, plechovky a jeden spící DJ.</p>',
      choices: [
        { t: 'Uklidit (−30 energie)', run() { S.energy = Math.max(0, S.energy - 30); return 'Uklizeno. Hygiena odchází spokojená. DJ taky.'; } },
        { t: 'Uplatit párkem', run() { if (Math.random() < .5) return 'Hygienik snědl párek, mrkl a odešel. Funguje to.'; addMoney('rg', -5000); return 'Hygienik je vegan. Pokuta 5 000 Kč.'; } },
      ] },
    { id: 'dogsBox', title: '🐕 Psi něco vyhrabali', html: '<p>Tvoji dva psi vyhrabali za halou starou plechovou krabici.</p>',
      choices: [
        { t: 'Otevřít', run() { if (Math.random() < .55) { addMoney('rg', 4000); return 'Staré mince! Svaťa je hned vykoupil za 4 000 Kč.'; } return 'Uvnitř je zrezivělá kukla a vzkaz „Fukes byl tady 2009“.'; } },
        { t: 'Zahrabat zpátky', run() { return 'Psi to hned vyhrabali znova. Teď je to jejich krabice.'; } },
      ] },
    { id: 'tea', title: '🍵 Lopuchův čaj', cond: () => S.tenants.lopuch.status === 'ok', html: '<p>Lopuch ti nabízí hrnek čaje z „vlastních bylinek ze střechy“.</p>',
      choices: [
        { t: 'Napít se', run() { if (Math.random() < .5) { S.energy = Math.min(130, S.energy + 40); return 'Cítíš se jako nový! +40 energie.'; } S.energy = Math.max(0, S.energy - 30); return 'Šest hodin jsi koukal na zeď a povídal si s kaktusem. −30 energie.'; } },
        { t: 'Odmítnout', run() { return 'Lopuch smutně vypil oba hrnky. Pak šel obejmout strom.'; } },
      ] },
    { id: 'youtuber', title: '🎥 YouTuber v RG studiu', html: '<p>Známý YouTuber chce natočit video v RG studiu. Nabízí 3 000 Kč.</p>',
      choices: [
        { t: 'Ano', run() { addMoney('rg', 3000); S.heat = Math.min(100, S.heat + 5); S.flags.promo = 1; return 'Video má 200 000 zhlédnutí. Na příští diskotéku přijde víc lidí!'; } },
        { t: 'Ne', run() { return 'Natočil to nakonec u Fukese. Video se jmenuje „JAK MĚ OŠIDIL DŘEVAŘ“.'; } },
      ] },
    { id: 'woodDeal', title: '🪵 Kšeft s Laďem', html: '<p>Laďo Mahdal:</p><blockquote>„Vlož 4 000 do dřeva, za dva týdny máš 6 500. V pohodě.“</blockquote>',
      choices: [
        { t: 'Vložit 4 000', run() { addMoney('rg', -4000); S.pending.push({ at: absWeek() + 2, k: 'ladoDeal' }); return 'Laďo kývl. Laďo je v pohodě.'; } },
        { t: 'Nevložit', run() { return 'Laďo pokrčil rameny a vrátil se ke kafi.'; } },
      ] },
    { id: 'console', title: '🎮 Svaťova konzole', html: '<p>Svaťa nabízí „skoro novou“ herní konzoli za 2 500 Kč.</p>',
      choices: [
        { t: 'Koupit', run() { addMoney('rg', -2500); addMoney('svata', 2500); if (Math.random() < .5) { addMoney('rg', 6000); return 'Funguje! Prodal jsi ji na bazaru za 6 000 Kč.'; } return 'Je to krabice od bot s nalepeným logem. Uvnitř je kámen.'; } },
        { t: 'Nekoupit', run() { return 'Svaťa ji prodal Bagrům za 9 000.'; } },
      ] },
    { id: 'goulash', title: '🍲 Majitelův guláš', html: '<p>Majitel areálu tě zve na guláš do své kanceláře ve věžáku.</p>',
      choices: [
        { t: 'Jít', run() { S.energy = Math.max(0, S.energy - 10); S.flags.rentDiscount = 2000; return 'Guláš byl výborný. Majitel slíbil slevu 2 000 Kč z příštího nájmu.'; } },
        { t: 'Nejít', run() { return 'Majitel si to zapsal do sešitu. Do sešitu, kam si píše věci.'; } },
      ] },
    { id: 'zdenaDeal', title: '🔧 Nabídka od Zdeny', html: '<p>Zdena:</p><blockquote>„Máš šikovný ruce. Budu ti dávat lepší melouchy, ale jen ty nejlepší auta.“</blockquote>',
      choices: [
        { t: 'Beru', run() { S.flags.zdenaBonus = 1; return 'Opravy u Zdeny teď platí o 30 % víc.'; } },
        { t: 'Nemám čas', run() { return 'Zdena pokrčil rameny. Melouch dostal Svaťa a ukradl z auta rádio.'; } },
      ] },
    { id: 'cables', title: '🔌 Ukradené kabely', html: '<p>V noci někdo ukradl kabely od repráků v RG studiu.</p>',
      choices: [
        { t: 'Zavolat policii', run() { S.heat = Math.min(100, S.heat + 15); addMoney('rg', 2000); return 'Policie sepsala protokol a dlouho koukala na DJ pult. Pojišťovna dala 2 000 Kč.'; } },
        { t: 'Vyřešit sám', run() { addMoney('rg', -2500); return 'Nové kabely za 2 500 Kč. Staré jsi pak našel u Svati ve výkupu.'; } },
      ] },
    { id: 'mayor', title: '🎩 Starosta chce VIP', html: '<p>Na minulé diskotéce byl starosta. Chce mít příště vlastní VIP stůl.</p>',
      choices: [
        { t: 'Dát mu VIP', run() { S.heat = Math.max(0, S.heat - 25); addMoney('rg', 2000); return 'Starosta je spokojený. Policie teď jezdí kolem trochu rychleji. −25 podezření.'; } },
        { t: 'Odmítnout', run() { S.heat = Math.min(100, S.heat + 10); return 'Starosta se urazil a poslal na tebe kontrolu hluku.'; } },
      ] },
    { id: 'kukla', title: '🐶 Pes a Fukesův metr', cond: () => S.tenants.fukes.status === 'ok', html: '<p>Pes přinesl Fukesův „metr“ na dřevo. Má osmdesát centimetrů.</p>',
      choices: [
        { t: 'Vrátit Fukesovi', run() { S.flags.fairFukes = 1; return 'Fukes zčervenal. Příště tě prý při řezání dřeva neošidí. (Uvidíme.)'; } },
        { t: 'Ukázat ho celé vesnici', run() { addMoney('fukes', -4000); return 'Půl vesnice si u Fukese vyžádalo peníze zpátky. Fukes −4 000 Kč. Pes je hrdina.'; } },
      ] },
  ];
  const absWeek = () => (S.month - 1) * WEEKS + S.week;

  // ---------- Stanice (interakce ve světě) ----------
  const STATION_INFO = {
    bagrovani: { label: '🚜 Bagrovat pro Bagry Moravia', job: 'dig', owner: 'bagry' },
    oprava: { label: '🔧 Melouch u Zdeny – oprava auta', job: 'repair', owner: 'zdena' },
    svarovani: { label: '🔥 Svařování v RG studiu (zakázka)', job: 'weld', owner: null },
    drevo: { label: '🪚 Řezat dřevo pro Fukese', job: 'saw', owner: 'fukes' },
    gauc: { label: '🛋️ Gauč' },
    lednice: { label: '🧊 Lednice – Monster' },
    disco: { label: '🪩 DJ pult – Diskotéka' },
    pc: { label: '💻 PC – žebříček a promo' },
    svata: { label: '♻️ Svaťův výkup – krabice s překvapením' },
    benzinka: { label: '⛽ Benzínka – obchod' },
  };
  CZ.Game.stationLabel = (id) => {
    const i = STATION_INFO[id]; if (!i) return '';
    if (id === 'gauc') return S.phase === 'day' ? '🛋️ Gauč – ukončit den' : '🛋️ Gauč – jít spát';
    return i.label;
  };
  CZ.Game.stationAvailable = (id) => {
    if (id === 'drevo') return S.tenants.fukes.status === 'ok' || S.tenants.fukes.status === 'evicted';
    return true;
  };

  CZ.Game.useStation = async function (id) {
    if (S.over || UI.open || CZ.MG.active) return;
    const info = STATION_INFO[id];
    if (info && info.job) {
      if (S.phase !== 'day') return UI.toast('V noci se nemaká. Teda… jen v RG studiu. 😏');
      if (S.done[id]) return UI.toast('Tohle už jsi dneska dělal. Zítra.');
      if (S.energy < JOB_ENERGY) return UI.toast('Nemáš energii. Najez se nebo jdi na gauč.', 'bad');
      const fukesBuys = id === 'drevo' && S.tenants.fukes.status === 'ok';
      CZ.Kom && CZ.Kom.job(info.job);
      const r = await CZ.MG.start(info.job, { zdenaBonus: S.flags.zdenaBonus, weldBonus: S.flags.weldBonus, gold: S.excavatorGold, cheat: fukesBuys && !S.flags.fairFukes, buyer: fukesBuys ? 'Fukes' : 'Laďo' });
      if (!r) return;
      S.energy -= JOB_ENERGY; S.done[id] = 1; S.totals.jobs++;
      if (id === 'svarovani') S.flags.weldBonus = 0;
      if (id === 'drevo' && fukesBuys) S.flags.fairFukes = 0;
      const owner = id === 'drevo' && !fukesBuys ? 'lado' : info.owner;
      addMoney('rg', r.pay); if (owner) addMoney(owner, Math.round(r.pay * 0.6) + (r.cheated || 0));
      UI.money(r.pay); CZ.Kom && CZ.Kom.jobResult(r.score);
      save(); return;
    }
    switch (id) {
      case 'gauc': return gauc();
      case 'lednice': {
        if (S.fridge >= 2) return UI.toast('Lednice je prázdná. Někdo vypil všechno. (Ty.)');
        if (me().money < 45) return UI.toast('Nemáš ani na Monster. Drama.', 'bad');
        S.fridge++; addMoney('rg', -45); S.energy = Math.min(130, S.energy + 20); UI.toast('Monster ⚡ +20 energie (−45 Kč)', 'good'); CZ.Audio.beep(660, .1); return;
      }
      case 'disco': return discoStart();
      case 'pc': return pcMenu();
      case 'svata': return svataBox();
      case 'benzinka': return shop();
    }
  };

  async function gauc() {
    if (S.phase === 'day') {
      const i = await UI.modal({ title: '🛋️ Konec dne?', html: '<p>Energie: <b>' + Math.round(S.energy) + '</b>. Ukončit den a jít do noci?</p><p class="muted">V noci se dá v RG studiu rozjet diskotéka u DJ pultu.</p>', buttons: [{ t: 'Do noci 🌙', cls: 'primary' }, { t: 'Ještě ne' }] });
      if (i === 0) { S.phase = 'night'; CZ.Audio.beep(220, .3, 'triangle'); UI.toast('🌙 Noc v Chronozóně. DJ pult čeká.'); kom('night', 2); save(); }
    } else {
      const i = await UI.modal({ title: '😴 Jít spát?', html: '<p>Týden skončí, ráno přijdou zprávy z Chronozóny.</p>', buttons: [{ t: 'Spát 💤', cls: 'primary' }, { t: 'Ještě ne' }] });
      if (i === 0) endWeek();
    }
  }

  async function discoStart() {
    if (S.phase !== 'night') return UI.toast('Diskotéka je jen v noci. Přes den je tu „nahrávací studio“. 😇');
    if (S.done.disco) return UI.toast('Dnešní diskotéka už proběhla. Jdi spát.');
    if (S.discoBan > 0) return UI.toast('🚔 Studio je pod dohledem policie ještě ' + S.discoBan + ' týd. Diskotéka nejde.', 'bad');
    const cost = 1500;
    const i = await UI.modal({ title: '🪩 Rozjet diskotéku?', html: '<p>DJ, bar a světla stojí <b>' + fmt(cost) + '</b>.</p><ul><li>🍺 klepni na hosta s pivem = bar</li><li>🍬 klepni na hosta s bonbónem = tajný kšeft (víc peněz, roste podezření)</li><li>🐕 když psi štěkají, jedou fízlové – <b>přestaň prodávat bonbóny</b></li><li>🥸 fízl v civilu netančí a má knír – tomu nic neprodávej!</li></ul><p>Podezření z minula: <b>' + Math.round(S.heat) + ' %</b></p>', buttons: [{ t: 'PUSTIT HUDBU 🎧', cls: 'primary' }, { t: 'Dneska ne' }] });
    if (i !== 0) return;
    if (me().money < cost) return UI.toast('Nemáš ani na DJe. Pusť si Spotify sám.', 'bad');
    addMoney('rg', -cost);
    kom('discoStart', 2);
    const r = await CZ.MG.start('disco', { heat: S.heat, premium: S.flags.premium, promo: S.flags.promo });
    S.done.disco = 1; S.flags.premium = 0; S.flags.promo = 0; S.totals.discos++;
    if (!r) return;
    if (r.busted) {
      S.totals.busts++; S.discoBan = 2; S.heat = 40; kom('bust', 4);
      const fine = 10000; addMoney('rg', -fine);
      news('RAZIE V RG STUDIU! Policie zabavila kasu a „podezřelé bonbóny“. RG tvrdí, že to byly Tic Tacy.', 'rg big');
      await UI.modal({ title: '🚨 RAZIE!', cls: 'fire', html: '<p>' + r.text + '</p><p>Zabavená kasa: <b>' + fmt(r.lost) + '</b><br>Pokuta: <b>' + fmt(fine) + '</b><br>Diskotéky zakázané na <b>2 týdny</b>.</p><p class="muted">„Byly to Tic Tacy, pane strážmistře.“</p>' });
    } else {
      addMoney('rg', r.pay); S.heat = CZ.clamp(S.heat * 0.5 + r.heat * 0.5, 0, 100); kom(r.pay > 6000 ? 'discoGood' : 'discoOk', 3);
      UI.money(r.pay);
      if (r.pay > 9000) news('RG studio pořádá „nahrávací session“ do 5 do rána. Celá vesnice tancuje. Nikdo nic neví.', 'rg');
    }
    save();
  }

  async function pcMenu() {
    const rows = ranking().map((r, i) => '<tr class="' + (r.k === 'rg' ? 'me' : '') + '"><td>' + (i + 1) + '.</td><td>' + r.name + '</td><td>' + statusText(r.k) + '</td><td class="num">' + fmt(r.money) + '</td></tr>').join('');
    const i = await UI.modal({ title: '💻 RG PC', html: '<table class="rank">' + rows + '</table><p>Podezření policie: <b>' + Math.round(S.heat) + ' %</b>' + (S.discoBan ? ' · zákaz diskoték: ' + S.discoBan + ' týd.' : '') + '</p>',
      buttons: [{ t: '📣 Instagram promo (1 000 Kč)', disabled: S.flags.promo || me().money < 1000 }, { t: 'Zavřít', cls: 'primary' }] });
    if (i === 0) { addMoney('rg', -1000); S.flags.promo = 1; UI.toast('Promo běží – na příští diskotéku přijde víc lidí.', 'good'); save(); }
  }

  async function svataBox() {
    if (S.tenants.svata.status !== 'ok') return;
    if (S.svataWeek === absWeek()) return UI.toast('Svaťa: „Krabice došly. Přijď příští týden, něco ukradnu. Teda… seženu.“');
    const i = await UI.modal({ title: '♻️ Svaťův výkup', html: '<p>Svaťa (zloděj):</p><blockquote>„Krabice s překvapením. 1 500. Odkud to je, se neptej. Fakt se neptej.“</blockquote>', buttons: [{ t: 'Koupit (1 500)', cls: 'primary', disabled: me().money < 1500 }, { t: 'Nekoupit' }] });
    if (i !== 0) return;
    S.svataWeek = absWeek(); addMoney('rg', -1500); addMoney('svata', 1500);
    const roll = Math.random();
    let txt;
    if (roll < .08) { addMoney('rg', 12000); txt = '💎 Starý Rolex! (asi pravý) Prodal jsi ho za 12 000 Kč.'; }
    else if (roll < .35) { addMoney('rg', 3500); txt = '🔊 Funkční repro s nálepkou RG studio… Svaťa ho ukradl tobě. Prodal jsi ho dál za 3 500 Kč.'; }
    else if (roll < .6) { addMoney('rg', 1500); txt = '🛞 Jedno kolo od Fukesovy dodávky. Fukes ho od tebe koupil zpátky za 1 500 Kč.'; }
    else if (roll < .8) { S.energy = Math.min(130, S.energy + 30); txt = '🥫 Konzervy gulášové polévky. Najedl ses. +30 energie.'; }
    else txt = '🐔 Lopuchova slepice. Živá. Naštvaná. Utekla.';
    await UI.modal({ title: 'Obsah krabice', html: '<p>' + txt + '</p>' });
    save();
  }

  async function shop() {
    const items = [
      { t: '🌭 Párek v rohlíku', p: 39, e: 25 }, { t: '☕ Káva z automatu', p: 35, e: 15 },
      { t: '⚡ Monster', p: 45, e: 20 }, { t: '🎟️ Stírací los', p: 50, lot: 1 },
    ];
    const html = '<p>Prodavačka: <i>„Zase vy? Párky jsou včerejší, ale dobrý.“</i></p><p>Energie: <b>' + Math.round(S.energy) + '</b> · Peníze: <b>' + fmt(me().money) + '</b></p>';
    const i = await UI.modal({ title: '⛽ BENZÍNKA', html, buttons: items.map(it => ({ t: it.t + ' – ' + it.p + ' Kč', disabled: me().money < it.p })).concat([{ t: 'Odejít', cls: 'primary' }]) });
    if (i >= items.length) return;
    const it = items[i]; addMoney('rg', -it.p);
    if (it.lot) {
      const r = Math.random();
      if (r < .01) { addMoney('rg', 20000); UI.modal({ title: '🎉 JACKPOT', html: '<p>Vyhrál jsi 20 000 Kč! Prodavačka omdlela.</p>' }); }
      else if (r < .12) { addMoney('rg', 500); UI.toast('Los: +500 Kč 🎉', 'good'); }
      else UI.toast('Los: „Zkuste to znovu.“ Klasika.');
    } else { S.energy = Math.min(130, S.energy + it.e); UI.toast(it.t + ' +' + it.e + ' energie', 'good'); }
    save();
    if (S.energy < 130) shop();
  }

  // ---------- Hlášky NPC ----------
  const TALK = {
    zdena: () => CZ.pick(['Kdo umí, ten opravuje. Kdo neumí, prodává dřevo jako Fukes.', 'Brzdy, olej, rozvody. A kafe. Hlavně kafe.', 'Až budeš mít čas, mám tu Octavii, co dělá „tuk tuk tuk“.', 'Já to tady přežiju všechny. Teda… možná kromě tebe.']),
    bagry: () => S.excavatorGold ? CZ.pick(['Viděls ten zlatej bagr? To je investice, vole.', 'Peníze jsou na to, aby se utrácely. Proto je nemáme.', 'Nájem? Zaplatíme. Někdy. Nějak.']) : CZ.pick(['Kopeme, kopeme. Kde to jde, kde to nejde.', 'Přemýšlíme o LED světlech na bagr. Pro respekt.', 'Bagr je život.']),
    lopuch: () => CZ.pick(['Cítíš tu energii? To je kopřiva.', 'Moje čajovna je zatím… v kontemplativní fázi.', 'Někdy si myslím, že mě tu nikdo nechce. Pak si dám čaj.']),
    svata: () => CZ.pick(['To není kradený, to je… přemístěný.', 'Já nekradu. Já jen věci najdu dřív, než je někdo ztratí.', 'Máš doma nějakej kov? Nebo kabely? Já se jen ptám.', 'Ten tvůj Monster v lednici… no, už není v lednici.', 'Kdyby se někdo ptal, já jsem byl celou noc doma.']),
    lado: () => CZ.pick(['Zítra jedu na montáž. Nebo pozítří. V pohodě.', 'Montáže, doma, montáže, doma. Střídám to. V pohodě.', 'V pohodě.', 'Dřevo je klidný. Já jsem klidnej. Všechno je v pohodě.', 'Nájem mám zaplacenej na tři měsíce dopředu. V pohodě.', 'Bagry zase něco koupili? V pohodě. Mě to nevadí.']),
    fukes: () => S.tenants.fukes.status === 'ok' ? CZ.pick(['Suchý dřevo, kamaráde. Suchý jak poušť. Neptej se, proč kape.', 'Metr je metr. Můj je jen trochu… úspornější.', 'Pro tebe speciální cena. Dvojnásobná.', 'Já nikoho neošidil. Oni se jen špatně podívali.', 'Mně se daří skvěle. Hlavně to neříkej majiteli.']) : CZ.pick(['…to nebyl můj benzín.', 'Kdo mi zapálil dřevo? Jo… já.', 'Pojištění je pro lidi, co plánujou vyhořet.']),
    ondra: () => CZ.pick(['Robine, ten počítač zase jede jak Fukesova dodávka. Přeinstaluju to.', 'Kdo zase stahoval „drivery“ z divnejch stránek? Svaťa?', 'RAM, kámo. Potřebuješ víc RAM. Všichni potřebujou víc RAM.', 'Já tady jen spravuju počítače. Co se děje v noci, nevím. Nic nevím.']),
    maro: () => CZ.pick(['Čau Robine! Kika chtěla jít domů, tak jsme přišli sem.', 'Dneska je party? Vždycky je party.', 'Viděls ten zlatej bagr? Kika chce taky jeden.', 'Já tu jen sedím. Sedím tu profesionálně.']),
    kika: () => CZ.pick(['Maro, pojď už… Ne, počkej, ještě chvíli.', 'Robine, máte tu hrozně hezký fialový světla.', 'Psi jsou nejlepší členové RG studia. Bez debat.', 'Kdo vypil všechny Monstery z lednice? Maro?']),
    stana: () => CZ.pick(['Taťko, můžu ti…? Taťko? Taťko, můžu ti podat klíč?', 'Přijel jsem kamionem! Taťko, viděls? Taťko, můžu ti ukázat kamion?', 'Taťko, můžu ti umýt auto? A pak kamion? Taťko?', 'Jedu za taťkou do servisu. Taťko, potřebuješ s něčím pomoct? Taťko? Taťko!', 'Zdena je nejlepší mechanik na světě. Fakt. Říkám to, protože je to pravda. A protože je to taťka.', 'Tvoje auto je fakt hezký, Robine. Fakt. Můžu ti ho umýt?', 'Pane majiteli, máte dneska krásnou kravatu!']),
    chromek: () => CZ.pick(['Já jsem v RG studiu od začátku. Od začátku čeho? Prostě od začátku.', 'Robine, dneska party? Já beru repráky. Teda… ty bereš repráky.', 'Ondro, mně zase nejde Wi-Fi. Jo, zase.', 'Člen RG studia, kámo. Mám i kartičku. Teda nemám, ale budu mít.']),
    macicek: () => CZ.pick(['Včera jsem vyhrál v loterii milion. Teda dva. Ale nemám je u sebe.', 'Znám se s majitelem, sníží ti nájem. Fakt. Už jsem mu volal. Teda zavolám.', 'Já jsem ten zlatej bagr navrhoval. Bagry mi za to dlužej.', 'Byl jsem na Mount Everestu. Dvakrát. Jednou v pondělí.', 'Fukes je můj bratranec. Teda není. Ale mohl by bejt.']),
    jarek: () => CZ.pick(['Natko, pojď, jdeme za Robinem do studia.', 'My s Natkou jsme tu jen na chvilku. Jako vždycky. Na celej večer.', 'Robine, ty psi jsou větší než minule. Fakt.']),
    natka: () => CZ.pick(['Jarku, nech ho, on pracuje.', 'Ahoj Robine! Máte tu hezky. Hlavně ty fialový světla.', 'Jarek říkal, že dneska bude klid. Jarek to říká vždycky.']),
    sedo: () => CZ.pick(['Psi jsou v pohodě, Robine. Nakrmil jsem je. Dvakrát. Oni tvrdili, že ne.', 'Můj pes a tvoji psi jsou nejlepší parta v areálu. Lepší než lidi.', 'Pohlídám ti je, jasně. Jen mi nech v lednici něco k pití.', 'Šeďo. Teda Lukáš. Ale Šeďo.']),
    tajny: () => CZ.pick(['…', 'Nevidíš mě.', 'Jsem tu jen pro… vodu. Minerálku.']),
    majitel: () => CZ.pick(['Nájem je splatný na konci měsíce. Ne „někdy“, pane studio.', 'Pozoruju vás ze věžáku. Všechny.', 'Ta vaše „nahrávací studia“ jsou nějak hlasitá v noci.']),
  };
  CZ.Game.talk = (k) => (TALK[k] ? TALK[k]() : '…');

  // ---------- Žebříček ----------
  function statusText(k) {
    const s = S.tenants[k].status;
    return { ok: '✅ drží se', gone: '🎒 odešel', burning: '🔥 hoří', burned: '🔥 vyhořel', evicted: '🚪 vystěhován' }[s] || s;
  }
  function ranking() {
    const arr = Object.keys(S.tenants).map(k => ({ k, name: TENANTS[k].name, money: S.tenants[k].money, status: S.tenants[k].status }));
    const alive = (r) => (r.status === 'ok' || r.status === 'burning' || r.status === 'burned') ? 1 : 0;
    return arr.sort((a, b) => alive(b) - alive(a) || b.money - a.money);
  }
  CZ.Game.ranking = ranking; CZ.Game.statusText = statusText;

  // ---------- Simulace ostatních nájemníků (týden) ----------
  function simulateAI() {
    const T = S.tenants, r = CZ.rand;
    // Zdena drží druhé místo – stahuje se těsně za RG studio
    const target = Math.max(8000, me().money * 0.84 + 1500);
    addMoney('zdena', Math.round((target - T.zdena.money) * 0.45 + r(1500, 3500)));
    if (T.bagry.status === 'ok') { addMoney('bagry', Math.round(r(6000, 12000))); if (Math.random() < .5) { const w = Math.round(r(3000, 9000) / 100) * 100; addMoney('bagry', -w); } }
    if (T.lopuch.status === 'ok') addMoney('lopuch', Math.round(r(-500, 2200)));
    if (T.svata.status === 'ok') addMoney('svata', Math.round(r(500, 4200)));
    if (T.lado.status === 'ok') addMoney('lado', Math.round(r(2300, 3200)));
    if (T.fukes.status === 'ok') addMoney('fukes', Math.round(r(-2500, 3500)));
    if (T.fukes.status === 'burned' || T.fukes.status === 'burning') addMoney('fukes', Math.round(r(-1000, 500)));
  }

  function payRent() {
    const T = S.tenants, lines = [];
    for (const k in T) {
      const t = T[k];
      if (!(t.status === 'ok' || t.status === 'burning' || t.status === 'burned')) continue;
      let rent = t.rent;
      if (k === 'rg' && S.flags.rentDiscount) { rent -= S.flags.rentDiscount; S.flags.rentDiscount = 0; }
      if (k === 'bagry' && t.money < rent) { addMoney('bagry', rent + 6000); lines.push('<li>Bagry Moravia na poslední chvíli prodaly radlici, řetěz a šéfovu kolekci tenisek.</li>'); }
      if (k === 'svata' && t.money < rent) addMoney('svata', rent);
      if (k === 'lado' && t.money < rent) addMoney('lado', rent);
      if (k === 'zdena' && t.money < rent) addMoney('zdena', rent);
      addMoney(k, -rent);
      lines.push('<li><b>' + TENANTS[k].name + '</b> zaplatil ' + fmt(rent) + (t.money < 0 ? ' – <span class="bad">je v mínusu!</span>' : '') + '</li>');
    }
    return lines;
  }

  // ---------- Konec týdne ----------
  async function endWeek() {
    if (S.over) return;
    const report = [];
    const costs = 1200 + 400;
    addMoney('rg', -costs);
    report.push('<li>Elektřina studia a žrádlo pro psy: <b>' + fmt(-costs) + '</b></li>');
    simulateAI();
    // vyplácení odložených kšeftů
    const now = absWeek();
    for (const p of S.pending.filter(x => x.at <= now)) {
      if (p.k === 'bagryLoan') {
        if (Math.random() < .55) { addMoney('rg', 7000); addMoney('bagry', -7000); report.push('<li>Bagry vrátily půjčku: 7 000 Kč a použitou pneumatiku. Zisk!</li>'); }
        else report.push('<li>Bagry „vrátily“ půjčku: přinesly zlatý řetěz, který se nedá prodat, protože je to sprej.</li>');
      }
      if (p.k === 'ladoDeal') { addMoney('rg', 6500); report.push('<li>Laďo vyplatil dřevěný kšeft: +6 500 Kč. V pohodě.</li>'); }
    }
    S.pending = S.pending.filter(x => x.at > now);
    const wasMonthEnd = S.week === WEEKS;
    let rentLines = null;
    if (wasMonthEnd) rentLines = payRent();

    // posun času
    S.heat = Math.max(0, S.heat - 15);
    if (S.discoBan > 0) S.discoBan--;
    const finished = wasMonthEnd && S.month === MONTHS;
    if (wasMonthEnd) { S.month++; S.week = 1; } else S.week++;
    S.phase = 'day'; S.energy = 100; S.done = {}; S.fridge = 0;
    S.flags.ladoAway = Math.random() < 0.45 ? 1 : 0; // Laďo střídá montáže a domov

    if (wasMonthEnd) {
      const mine = me();
      if (mine.money < 0) S.lateMonths++; else S.lateMonths = 0;
      await UI.modal({ title: '🏢 KONEC MĚSÍCE – NÁJMY', html: '<p>Majitel areálu obchází nájemníky s bločkem.</p><ul>' + rentLines.join('') + '</ul>' +
        (mine.money < 0 ? '<p class="bad"><b>Jsi v mínusu ' + fmt(mine.money) + '!</b> Majitel: „Ještě jednou a letíte.“</p>' : '<p class="good">RG studio zaplaceno. Majitel kývl. To je u něj maximum.</p>') });
      if (S.lateMonths >= 2) return gameOver();
      kom(mine.money < 0 ? 'rentDebt' : 'rentPaid');
    }
    if (finished) return finale();

    // scénář a drby
    const scripted = SCRIPT.filter(e => e.m === S.month && e.w === S.week).map(e => e.run()).filter(Boolean);
    const pool = Object.keys(GOSSIP).filter(k => S.tenants[k].status === 'ok' || (k === 'fukes' && S.tenants.fukes.status !== 'evicted'));
    for (let i = 0; i < 2; i++) { const k = CZ.pick(pool); news(CZ.pick(GOSSIP[k]), k); }
    const recent = S.news.filter(n => n.m === S.month && n.w === S.week).map(n => '<li class="' + n.tag + '">' + n.text + '</li>').join('');
    if (!scripted.length) kom('morning', 2);
    await UI.modal({ title: '☀️ Ráno · Měsíc ' + S.month + ' / ' + MONTHS + ' · Týden ' + S.week, html: '<h4>Tvoje účty</h4><ul>' + report.join('') + '</ul><h4>📰 Chronozóna Zprávy</h4><ul class="news">' + recent + '</ul><p>Na účtu máš <b>' + fmt(me().money) + '</b>. Nájem: <b>' + fmt(me().rent) + '</b> / měsíc.</p>', buttons: [{ t: 'Jdu makat 💪', cls: 'primary' }] });
    for (const sc of scripted) await UI.modal(sc);
    // náhodná událost s volbou
    if (Math.random() < 0.7) {
      const avail = EVENTS.filter(e => !S.usedEvents.includes(e.id) && (!e.cond || e.cond()));
      if (avail.length) {
        const e = CZ.pick(avail); S.usedEvents.push(e.id);
        const i = await UI.modal({ title: e.title, html: e.html, buttons: e.choices.map((c, j) => ({ t: c.t, cls: j === 0 ? 'primary' : '' })) });
        const txt = e.choices[i].run();
        await UI.modal({ title: e.title, html: '<p>' + txt + '</p>' });
      }
    }
    if (S.week === WEEKS) { UI.toast('⚠️ Konec měsíce! Dnes v noci se platí nájem: ' + fmt(me().rent), 'bad'); kom('rentWeek'); }
    save();
  }
  CZ.Game.endWeek = endWeek;

  async function gameOver() {
    S.over = true; save();
    CZ.Audio.siren(); kom('gameOver', 4);
    const i = await UI.modal({ title: '🚪 VYSTĚHOVÁN', cls: 'fire', html: '<p>Dva měsíce v mínusu. Majitel vyměnil zámky na RG studiu.</p><p>Psi zůstali. Prý „patří k areálu“.</p><p>Laďo Mahdal ti přes plot zamával. V pohodě.</p>', buttons: [{ t: 'Zkusit znovu', cls: 'primary' }] });
    if (i === 0) { CZ.Game.newGame(); CZ.Main.reset(); }
  }

  async function finale() {
    S.over = true;
    // Finále je režírované: RG studio musí skončit první. Kdo by ho přeskočil, toho potká „nečekaná událost“.
    const twist = {
      zdena: 'Zdena v posledním týdnu koupil hydraulický zvedák „na budoucnost“.', lado: 'Laďo v pohodě daroval půlku úspor hasičům. Prý za Fukese.',
      svata: 'Svaťovi policie zabavila vagon Českých drah.', bagry: 'Bagry objednaly druhý zlatý bagr. Z Dubaje.',
      lopuch: '', fukes: '',
    };
    const extra = []; // pořadí: RG > Zdena > Laďo > Svaťa > Bagry
    const top = me().money, share = { zdena: 0.9, lado: 0.75, svata: 0.65, bagry: 0.55 };
    for (const k in S.tenants) {
      if (k === 'rg') continue;
      const t = S.tenants[k];
      const cap = top > 0 ? top * (share[k] || 0.5) : top - 1000 * (1 + (1 - (share[k] || 0.5)) * 5);
      const cut = Math.round((t.money - cap) / 100) * 100;
      if (cut > 0 && twist[k] && (t.money >= top || cut >= 2000)) { addMoney(k, -cut); extra.push('<li>' + twist[k] + ' (' + fmt(-cut) + ')</li>'); }
    }
    save();
    if (extra.length) await UI.modal({ title: '😱 POSLEDNÍ TÝDEN', html: '<p>Těsně před koncem sezóny se stalo něco nečekaného…</p><ul>' + extra.join('') + '</ul>' });
    const rk = ranking();
    const fate = {
      rg: 'Král Chronozóny. Svařování, party do rána, legenda. Nikdo nic neví. 👑',
      zdena: 'Zdena opravil všechno, kromě Fukesova metru. Skoro král.',
      lado: 'Přežil v klidu. Laďo je v pohodě. Vždycky byl.',
      svata: 'Přežil díky výkupu všeho, co nebylo přišroubované.',
      bagry: 'Přežili, ale utratili ' + fmt(S.tenants.bagry.wasted) + '. Zlatý bagr stojí na dvoře jako pomník.',
      fukes: 'Vyhořel. Doslova. Prý teď prodává dřevo na Slovensku. Metr má sedmdesát.',
      lopuch: 'Odešel jako první. Slepice se nenašla.',
    };
    const rows = rk.map((r, i) => '<tr class="' + (r.k === 'rg' ? 'me' : '') + '"><td>' + (i + 1) + '.</td><td><b>' + r.name + '</b><br><small>' + fate[r.k] + '</small></td><td class="num">' + fmt(r.money) + '</td></tr>').join('');
    const won = rk[0].k === 'rg';
    CZ.Audio.fanfare(); kom('finale', 4);
    const i = await UI.modal({ title: won ? '👑 RG STUDIO VLÁDNE CHRONOZÓNĚ' : '🏁 KONEC SEZÓNY', cls: 'finale', html: '<p>Půl roku v Chronozóně je za námi. Kdo se udržel?</p><table class="rank big">' + rows + '</table><p class="muted">Statistiky: ' + S.totals.jobs + ' melouchů · ' + S.totals.discos + ' diskoték · ' + S.totals.busts + ' razií</p>', buttons: [{ t: 'Nová sezóna', cls: 'primary' }] });
    if (i === 0) { CZ.Game.newGame(); CZ.Main.reset(); }
  }
  CZ.Game._finale = finale; // pro test
})(window.CZ);
