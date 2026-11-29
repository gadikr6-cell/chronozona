// Chronozóna – komentátor Mirek: titulky + hlas (Web Speech API, česky). Reaguje na místa, práci, noc, nájmy a drama.
'use strict';
(function (CZ) {
  const $ = (s) => document.querySelector(s);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  let voice = null, hideT = 0, lastSay = 0, lastPrio = 0, unlocked = false, storyPool = [];
  const cool = {}; // cooldown podle klíče

  const LINES = {
    start: ['Dobrý den, vážení diváci, vítejte v Chronozóně! Jmenuji se Mirek a celou sezónu vám budu komentovat každý krok. RG studio vstupuje do hry!',
      'Krásný den v Strání, sedm nájemníků, jeden majitel a nájem, který nikdo nemá. Začínáme!'],
    back: ['A je zpátky! RG studio se vrací do Chronozóny. Majitel už brousí bloček.', 'Vítejte zpátky u přenosu z Chronozóny. Kde jsme to skončili? Jo, u dluhů.'],
    rg: ['Robin vchází do RG studia. Ondra zase něco instaluje, Maro s Kikou okupují halu. Klasika.', 'RG studio vchází do svého studia. Přes den svářečka, v noci party. Oficiálně se tu nahrává.', 'Domácí půda! Lednice, gauč, surf pod stropem. Tady se rodí legendy.', 'Studio. Fialová světla, herní počítače a vůně, kterou nebudeme komentovat.'],
    zdena: ['Dílna Zdena servis. Tady se opravuje rychleji, než Bagry stihnou něco koupit.', 'Zdena, nejspolehlivější chlap v areálu. Zatím.'],
    bagry: ['Vstupujeme na dvůr Bagry Moravia. Pozor na hlavu, tady se lítá s penězi.', 'Bagry Moravia! Tým, který umí utratit víc, než vykope.'],
    lopuch: ['Lopuchova zahrádka. Bylinky, kaktus a smutek.', 'Tady sídlí Lopuch. Prý čajovna. Já tu viděl jednoho zákazníka. Byl to Lopuch.'],
    lopuchGone: ['Lopuchova zahrádka. Prázdná. Jen kaktus tu ještě drží pozici.'],
    svata: ['Svaťův výkup. Co tady neprodáš, to jsi nikdy neměl.', 'Svaťa! Muž, který koupí i vlastní kliku od dveří.'],
    lado: ['Laďo Mahdal. Klid, pohoda, nulový stres. Čím se živí, nikdo neví.', 'Laďo. Jediný člověk v Chronozóně, kterého nic nerozhodí.'],
    fukes: ['Blížíme se k Fukesovi. Držte si peněženky, vážení!', 'Sklad dřeva Vyjebance Fukese. Metr tu má osmdesát centimetrů a suché dřevo kape.', 'Fukes! Nejpoctivější podvodník na Moravě.'],
    fukesBurned: ['Spáleniště po Fukesovi. Shořelo i dřevo, které už třikrát prodal.'],
    benzinka: ['Benzínka! Párky, Monstery a stírací losy. Strava šampionů.', 'Benzínka. Tady se doplňuje energie a ztrácí důstojnost.'],
    hospoda: ['Hospoda U Zlatého bagru. Bagry Moravia tu mají vlastní stůl. A vlastní dluh.', 'Hospoda! Tady se dozvíte všechno dřív než ve zprávách.'],
    vecerka: ['Večerka. Otevřeno nonstop, i když tvrdí, že do deseti.'],
    hriste: ['Fotbalové hřiště. Místní derby se tu hraje každou neděli. Rozhodčí utíká každou neděli.', 'Hřiště! Kdyby se tu hrálo jako se v Chronozóně utrácí, byli bychom mistři světa.'],
    kaplicka: ['Kaplička. Dobré místo na modlitbu za nájem.', 'U kapličky. Fukes sem prý chodí prosit o odpuštění. Každý týden.'],
    obecni: ['Obecní úřad. Tady se papíry ztrácejí rychleji než Bagrům peníze.'],
    stana: ['Kamion! Staňa Beloch přijíždí kamionem do servisu za taťkou. Taťko, můžu ti… Taťko!', 'A hele, Staňa Beloch! Zase jede do servisu za taťkou. Taťko, taťko, můžu ti podat klíč?', 'Staňa Beloch přijíždí do areálu. Vlezdoprdelka roku, vážení, letos opět bez konkurence!', 'Staňa jede za tátou do servisu. Zdena se tváří, že ho nevidí. Nepomáhá to.'],
    mirka: ['Pozor, černý Brouk! Učitelka Mirka objíždí vesnici. Kdo nemá úkol, schovat se!', 'Učitelka Mirka ve svém černém Brouku. Rychlost přesně padesát, blinkr vždycky. Vzor pro celou obec.', 'Černý Volkswagen Brouk, vážení. Učitelka Mirka zase kontroluje, jestli děti nekouří za večerkou.'],
    tajny: ['Černé auto bez světel u RG studia. Komentátor nic neviděl. Komentátor je slepý.', 'Někdo přijel. Nikdo neví kdo. Nikdo se neptá. Takhle to v Chronozóně chodí.'],
    village: ['RG studio vyráží do vesnice! Nádherná procházka, ale nájem se sám nezaplatí.', 'Daleko od areálu, vážení. Majitel to vidí z věžáku. Majitel vidí všechno.', 'Strání v celé kráse. Domky, zahrady, a nikdo netuší, co se děje v noci v RG studiu.'],
    forest: ['Les! Tady prý Fukes zakopal svoje svářečky. A pár lidí, co mu dlužili.', 'Vstupujeme do lesa. Klid, ptáci a žádný nájem. Zatím.'],
    farAway: ['Vážení, RG studio je teď na úplném kraji vesnice. Kdyby to Bagry věděly, pronajaly by mu studio.'],
    ride_merc: ['Robin nasedá do černého Mercedesu! Hvězda na kapotě, hvězda za volantem.', 'Černý Mercedes vyjíždí! Majitel areálu se dívá z věžáku a počítá, kolik to stálo.'],
    ride_caddy: ['Modrý Volkswagen Caddy! Praktický, spolehlivý a s místem na tři repráky a dva psy.', 'Robin bere Caddyho. To bude nějaká zakázka. Nebo party. Nebo obojí.'],
    ride_ninja: ['Zelená Kawasaki Ninja! Vážení, tohle bude rychlé! Držte si klobouky!', 'Ninja startuje! Učitelka Mirka by teď sáhla po pětce za rychlost.'],
    ride_husq: ['Bílá Husqvarna, kroska jako hrom! Teď se jezdí i tam, kde cesta není!', 'Husqvarna! Pole, louky, Fukesovo dřevo… nic není v bezpečí.'],
    ride_car: ['Robin sedá do cizího auta. Komentátor nic neviděl. Komentátor je slepý.'],
    hitch: ['Robin stopnul auto přímo na silnici a sedl si dovnitř! Řidič teď jde pěšky. Takhle se to v Chronozóně dělá!', 'Stopnuté auto, vážení! Svaťa by byl hrdý.'],
    crash: ['Bum! Tohle bude škrábanec. Zdena servis si mne ruce.', 'Au! Kdo tam dal tu zeď? Jo, ta tam byla vždycky.'],
    ladoAway: ['Laďo Mahdal je zrovna na montáži. Dodávka pryč, dům prázdný. Klid. V pohodě.'],
    npc_chromek: ['Staňa Chromek, člen RG studia. Prý je tu od začátku. Nikdo neví, od začátku čeho.'],
    npc_macicek: ['Pozor, Jan Macíček! Cokoliv vám řekne, je lež. Včetně pozdravu.', 'Jan Macíček! Muž, který byl dvakrát na Everestu. Jednou v pondělí.'],
    npc_jarek: ['Jarek David a Natka! Nejroztomilejší pár Chronozóny. Prý jsou tu jen na chvilku. Jako vždycky.'],
    npc_natka: ['Natka! Jediná v areálu, kdo umí Jarka zastavit jedním pohledem.'],
    npc_sedo: ['Šeďo, Lukáš Zámečník! Hlídač psů a jediný, koho Robinovi psi poslouchají. A to má ještě vlastního psa!'],
    npc_svata: ['Svaťa. Zloděj. Říkám to nahlas, protože on stejně neposlouchá. Zrovna něco krade.', 'Pozor na kapsy, vážení! Svaťa je v dosahu.'],
    npc_stana: ['Staňa Beloch dorazil kamionem! Taťko, můžu ti… Taťko!'],
    npc_ondra: ['Ondra Reňák u počítačů. Kdyby nebyl Ondra, RG studio by jelo na Windows 98.'],
    npc_lado: ['Laďo Mahdal je doma, mezi montážemi. V pohodě.'],
    story: [
      'Víte, proč Bagry Moravia nekoupily navigaci? Protože by jim ukázala, kudy odchází peníze.',
      'Historka z Chronozóny: jednou Fukes prodal dřevo majiteli areálu. Majitel ho pak prodal zpátky Fukesovi. Dvakrát dráž. Od té doby se nemluví.',
      'Ondra Reňák jednou opravoval Svaťovi počítač. Našel v něm tři harddisky. Ani jeden nebyl Svaťův.',
      'Laďo Mahdal kdysi viděl, jak hoří Fukesova dílna. Řekl jen: v pohodě. A dopil kafe.',
      'Ví se, proč Zdena nikdy nebere telefon? Protože vždycky volá Staňa. Taťko, taťko.',
      'Maro a Kika přišli do studia na pět minut. Bylo to před třemi měsíci. Pořád tam jsou.',
      'Lopuch jednou zkoušel prodávat čaj Bagrům. Koupili celou zásobu. Pak zjistili, že to není pivo.',
      'Svaťa má ve výkupu ceduli: Kupujeme vše. Pod ní menší ceduli: Na původ se neptáme. A pod ní ještě menší: Fukesi, ty ne.',
      'Robinovi psi jsou nejlépe placení zaměstnanci v areálu. Dostávají párek každý den. Nájem neplatí.',
      'Majitel areálu prý spí ve věžáku s dalekohledem. Kdo nezaplatí, toho uvidí i v noci.',
      'Bagry jednou vykopaly poklad. Byl to jejich vlastní zlatý řetěz, ztracený o týden dřív. Oslavovali tři dny.',
      'Proč Fukes nosí metr osmdesát centimetrů? Říká, že je to metr. Zbytek je provize.',
      'Ondra prý jednou zrychlil počítač o dvě stě procent. Stačilo odinstalovat dvacet her, které tam nahrál Maro.',
      'Učitelka Mirka jednou dala pětku i navigaci v autě. Že prý zbytečně odbočuje.',
      'Staňa Beloch jednou Zdenovi podal klíč. Zdena se tak lekl, že ho pustil na nohu. Staňovi. Od té doby podává jen kafe.',
      'Kika chtěla, aby Maro uklidil studio. Maro uklidil sebe. Na gauč.',
      'Zlatý bagr Bagrů Moravia má vlastní pojištění. Bagry samotné žádné nemají.',
      'V Chronozóně platí jednoduché pravidlo: co se stane v noci v RG studiu, nahrálo se v nahrávacím studiu. Tečka.',
      'Jednou se Svaťa pokusil vykoupit Laďovo dřevo. Laďo řekl v pohodě a dal mu ho zadarmo. Svaťa to nedokázal pochopit dodnes.',
      'Robin kdysi přivařil Fukesovi zámek k bráně. Fukes ho tři dny zkoušel prodat jako umění.',
      'Jan Macíček jednou tvrdil, že umí řídit kamion. Staňa Beloch mu ho půjčil. Macíček ho pak tři hodiny hledal na parkovišti. Stál vedle něj.',
      'Šeďo jednou hlídal Robinovy psy. Když se Robin vrátil, psi měli nový obojek, Šeďo měl nový obojek a Šeďův pes měl Robinovu bundu.',
      'Svaťa jednou ukradl Laďovi dodávku. Laďo byl na montáži. Když se vrátil, dodávka stála zpátky, umytá. Svaťa prý nevěděl, co s ní.',
      'Jarek s Natkou přišli do RG studia „jen pozdravit“. Pozdravili v sedm večer. Odcházeli v sedm ráno.',
      'Staňa Chromek se jednou přihlásil na Wi-Fi RG studia. Od té doby se Ondra Reňák přestal smát.',
      'Bagry Moravia mají na dvoře pět bagrů. Kopou jedním. Zbylé čtyři prý „dělají dojem“.',
      'Staňa Beloch zaparkoval kamion před servisem a zavolal: Taťko, můžu ti… A Zdena zamkl dveře.',
    ],
    idle: ['Stojí. Pořád stojí. Vážení, toto je nejnapínavější stání sezóny.', 'Žádný pohyb. Buď přemýšlí, nebo usnul. U RG studia obojí možné.', 'Tak co, budeme makat, nebo jen koukat na Svaťu?'],
    lowEnergy: ['Energie dochází! Chtělo by to párek z benzínky nebo Monster z lednice.', 'Hráč vypadá jako Lopuch po čaji. Doplnit energii, prosím!'],
    jobStart: { weld: ['Svařování v RG studiu! Kuklu na hlavu, zákazník čeká.', 'RG studio svařuje! Jiskry lítají, pozor na fialové LEDky!'], repair: ['Melouch u Zdeny. Teď se ukáže, jestli poznáš klíč od kladiva.'], dig: ['Bagrování! A pozor, uprostřed parkuje šéfův Mercedes!'], saw: ['Řezání dřeva pro Fukese! Uvidíme, o kolik tě tentokrát ošidí.', 'Pila v ruce, Fukes za zády. Hlídejte si výplatu!'] },
    jobGood: ['Výborně! Tohle byla práce jak z učebnice!', 'Mistrovský výkon! Takhle se v Chronozóně vydělávají prachy!', 'Nádhera, vážení! Ruce jak chirurg!'],
    jobBad: ['No… to se nepovedlo. Ale peníze jsou peníze.', 'Au. Tohle by zvládl i Fukes. A to je co říct.', 'Slabší výkon. Doufejme, že se to nikdo nedozví. Já jsem to právě řekl do éteru.'],
    night: ['Padá noc na Chronozónu. A v RG studiu se rozsvěcují… nahrávací světla.', 'Noc! Ideální čas na nahrávání. Hlavně hlasitě. A do rána.'],
    discoStart: ['Hudba hraje, lidi tancují! Diskotéka v RG studiu začíná. Oficiálně nahrávací session.'],
    discoGood: ['To byla noc! Kasa plná, policie nic neví. RG studio boduje!'],
    discoOk: ['Klidná noc v RG studiu. Hlavně pivo a jeden usnulý DJ.'],
    bust: ['Razie! Razie v RG studiu! Tohle bude bolet, vážení!', 'Modrá světla! Policie v podniku! Tic Tacy, pane strážmistře, to byly Tic Tacy!'],
    morning: ['Dobré ráno, Chronozóno! Nový týden, nové drby.', 'Ranní přehled je tady. Kdo co utratil, kdo co spálil.'],
    rentWeek: ['Pozor, konec měsíce! Dnes v noci se platí nájem. Majitel už si leští bloček.'],
    rentPaid: ['Nájem zaplacen! RG studio přežívá další měsíc!'],
    rentDebt: ['Mínus na účtu! Ještě jednou a majitel vymění zámky!'],
    lopuchLeaves: ['A je to tady! Lopuch odchází z Chronozóny! První vyřazený! Se slepicí a s dluhem!'],
    goldBagr: ['Neuvěřitelné! Bagry Moravia mají ZLATÝ BAGR! Peníze nemají, ale zlatý bagr mají!'],
    fire: ['Hoří! Fukes hoří! Dílna v plamenech, vážení, tohle je největší drama sezóny!'],
    fukesOut: ['Fukes končí! Vystěhován! Odjíždí s dodávkou plnou mokrého dřeva! Dřevo po něm bere Laďo.'],
    rentUp: ['Majitel zdražuje! Patnáct procent! V areálu zavládla panika!'],
    raidNews: ['RG studio ve zprávách. Tic Tacy, vážení. Oficiálně to byly Tic Tacy.'],
    gameOver: ['Konec! RG studio vystěhováno! Psi zůstávají v areálu. Smutný den pro Chronozónu.'],
    finale: ['Je dobojováno! RG studio je králem Chronozóny! Neuvěřitelná sezóna, vážení, děkuji, že jste byli s námi!'],
  };

  function pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices();
    return vs.find(v => /^cs/i.test(v.lang) && /zuzana|iveta|jakub|antonin/i.test(v.name)) || vs.find(v => /^cs/i.test(v.lang)) || null;
  }
  if ('speechSynthesis' in window) { voice = pickVoice(); speechSynthesis.onvoiceschanged = () => { voice = pickVoice(); }; }

  const K = CZ.Kom = {
    voiceOn: true,
    init() {
      try { K.voiceOn = localStorage.getItem('chronozona_voice') !== '0'; } catch (e) { /* bez úložiště výchozí zapnuto */ }
      const b = $('#btnVoice'); if (b) { b.textContent = K.voiceOn ? '🎙️' : '🤐'; b.addEventListener('click', K.toggle); }
    },
    toggle() {
      K.voiceOn = !K.voiceOn; const b = $('#btnVoice'); if (b) b.textContent = K.voiceOn ? '🎙️' : '🤐';
      try { localStorage.setItem('chronozona_voice', K.voiceOn ? '1' : '0'); } catch (e) { /* nevadí */ }
      if (!K.voiceOn && 'speechSynthesis' in window) speechSynthesis.cancel();
      CZ.UI.toast(K.voiceOn ? '🎙️ Komentátor mluví' : '🤐 Komentátor jen v titulcích');
    },
    // iOS/Safari pustí hlas jen po dotyku: volat z handleru kliknutí
    unlock() {
      if (unlocked || !('speechSynthesis' in window)) return; unlocked = true;
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* bez hlasu */ }
    },
    say(text, prio = 1) {
      const now = performance.now();
      if (prio < lastPrio && now - lastSay < 5000) return false; // nepřerušuj důležitější hlášku
      if (prio <= 1 && now - lastSay < 7000) return false;       // drobnosti nespamuj
      lastSay = now; lastPrio = prio;
      const box = $('#kom'); $('#komText').textContent = text; box.classList.remove('hidden', 'out');
      clearTimeout(hideT); hideT = setTimeout(() => box.classList.add('out'), Math.max(4500, text.length * 75));
      if (K.voiceOn && !CZ.Audio.muted && 'speechSynthesis' in window) {
        try {
          if (prio >= 2) speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
          u.lang = 'cs-CZ'; if (voice) u.voice = voice; u.rate = 1.08; u.pitch = 0.9;
          speechSynthesis.speak(u);
        } catch (e) { /* titulky stačí */ }
      }
      return true;
    },
    // klíčovaná hláška s cooldownem (v sekundách)
    line(key, prio = 1, cd = 0) {
      const now = performance.now();
      if (cd && cool[key] && now - cool[key] < cd * 1000) return false;
      const arr = LINES[key]; if (!arr) return false;
      const ok = K.say(pick(arr), prio); if (ok) cool[key] = now; return ok;
    },
    quietFor() { return (performance.now() - lastSay) / 1000; },
    story() {
      if (!storyPool.length) storyPool = LINES.story.slice().sort(() => Math.random() - .5);
      lastPrio = 0; lastSay = 0; // vtip má přednost před drobnými hláškami, ale ne před dramatem
      K.say(storyPool.pop(), 1);
    },
    job(type) { const a = LINES.jobStart[type]; if (a) K.say(pick(a), 2); },
    jobResult(score) { K.line(score >= 0.6 ? 'jobGood' : 'jobBad', 2); },
  };
})(window.CZ);
