import type {
  BasketType,
  Language,
  PullMode,
  RoastLevel,
  TasteBalance,
  TasteTag,
} from '../types';

export interface Translations {
  appName: string;
  tagline: string;
  nav: {
    log: string;
    beans: string;
    history: string;
    gear: string;
    settings: string;
  };
  common: {
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    close: string;
    add: string;
    repeat: string;
    confirm: string;
    searchPlaceholder: string;
    optional: string;
    none: string;
    daysOld: (days: number, est: boolean) => string;
    remaining: (g: number) => string;
    shotsCount: (n: number) => string;
  };
  onboarding: {
    welcome: string;
    subtitle: string;
    quickSetupTitle: string;
    quickSetupDesc: string;
    quickSetupBtn: string;
    orChooseOwn: string;
    loadSampleToggle: string;
    loadSampleDesc: string;
    startBrewing: string;
  };
  logger: {
    title: string;
    selectBean: string;
    noActiveBeans: string;
    addFirstBean: string;
    prefilledFromLast: string;
    prefilledFromRepeat: string;
    draftRestored: string;
    discardDraft: string;
    timer: {
      title: string;
      start: string;
      resume: string;
      markPi: string;
      markFirstDrip: string;
      stop: string;
      reset: string;
      running: string;
      piRecorded: string;
      dripRecorded: string;
      hint: string;
    };
    fields: {
      grind: string;
      dose: string;
      yield: string;
      ratio: string;
      flow: string;
      basket: string;
      mode: string;
      preInfusion: string;
      firstDrip: string;
      totalTime: string;
      taste: string;
      texture: string;
      rating: string;
      notes: string;
      notesPlaceholder: string;
      forFriend: string;
      forFriendHint: string;
    };
    saveShot: string;
    shotSaved: string;
    coachTitle: string;
    pullAnother: string;
    viewBeanTable: string;
    milkHint: string;
    openCoachGuide: string;
  };
  coachGuide: {
    title: string;
    subtitle: string;
    roastCapsTitle: string;
    roastTableAria: string;
    roastCols: {
      roast: string;
      sweetSpot: string;
      maxCap: string;
    };
    maxPrefix: string;
    decafBadge: string;
    decafNote: string;
    milkBadge: string;
    milkNote: string;
    milkLoggingTitle: string;
    milkLoggingBody: string;
    tagsTitle: string;
    withMilkHighlightBadge: string;
    tagEffects: Record<TasteTag, string>;
    disambigTitle: string;
    disambigBody: string;
    singleVarTitle: string;
    singleVarBody: string;
  };
  beans: {
    title: string;
    activeTab: string;
    archivedTab: string;
    addBean: string;
    editBean: string;
    archive: string;
    unarchive: string;
    deleteConfirm: string;
    emptyActive: string;
    emptyArchived: string;
    sweetSpot: string;
    pinnedRecipe: string;
    autoBest: string;
    pinShot: string;
    pinned: string;
    brewGuide: string;
    viewGuide: string;
    guideBadge: string;
    downloadGuide: string;
    uploadGuide: string;
    removeGuide: string;
    trendGrind: string;
    trendTime: string;
    chart: {
      ratioTitle: string;
      grindTimeTitle: string;
      targetBand: (lo: string, hi: string) => string;
      dialingIn: string;
      grindAxis: string;
      timeAxis: string;
      bestRatio: string;
      bestGrind: string;
      bestTime: string;
      ariaRatio: string;
      ariaGrindTime: string;
    };
    refTableTitle: string;
    tableCols: {
      date: string;
      grind: string;
      doseYield: string;
      timing: string;
      taste: string;
      rating: string;
      action: string;
    };
    form: {
      name: string;
      roaster: string;
      roastLevel: string;
      decaf: string;
      blendNote: string;
      flavorNotes: string;
      bagWeight: string;
      remainingG: string;
      dateType: string;
      roastDate: string;
      mhdDate: string;
      shelfLife: string;
      months: string;
    };
  };
  history: {
    title: string;
    empty: string;
    filterAll: string;
    deleteConfirm: string;
    equipment: string;
    basketMode: string;
    doseOut: string;
    coachTip: string;
    showCoach: string;
    forFriend: string;
  };
  gear: {
    title: string;
    machine: string;
    grinder: string;
    searchMachine: string;
    searchGrinder: string;
    addCustomMachine: string;
    addCustomGrinder: string;
    specs: {
      portafilter: string;
      brewTemp: string;
      pressure: string;
      maxPi: string;
      baskets: string;
      dialRange: string;
      stepSize: string;
      micronsPerStep: string;
      burrs: string;
      trueZero: string;
      trueZeroHint: string;
    };
    quickSelectDefault: string;
    saved: string;
  };
  settings: {
    title: string;
    language: string;
    theme: string;
    themeSystem: string;
    themeLight: string;
    themeDark: string;
    backupTitle: string;
    exportJson: string;
    importJson: string;
    exportCsv: string;
    sampleDataTitle: string;
    loadSampleBtn: string;
    clearAllBtn: string;
    clearConfirm: string;
    importSuccess: string;
    importError: string;
    sampleLoaded: string;
    allCleared: string;
    offlineBadge: string;
  };
  caffeine: {
    title: string;
    sleepSafe: string;
    safeNow: string;
    under50By: (time: string) => string;
    halfLife: string;
    peak: (mg: number) => string;
    dailyLimit: (limit: number) => string;
    shotsToday: (n: number) => string;
    historyBtn: string;
    heatmapTitle: string;
    last16Weeks: string;
    today: string;
    avgDay: string;
    peakLabel: string;
    less: string;
    more: string;
    statuses: {
      clear: string;
      warming: string;
      zone: string;
      caffeinated: string;
      high: string;
    };
  };
  enums: {
    roast: Record<RoastLevel, string>;
    basket: Record<BasketType, string>;
    mode: Record<PullMode, string>;
    taste: Record<TasteBalance, string>;
    tag: Record<TasteTag, string>;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appName: 'EspressoDepresso',
    tagline: 'Fast Espresso Dial-In Journal',
    nav: {
      log: 'Log',
      beans: 'Beans',
      history: 'Shots',
      gear: 'Gear',
      settings: 'Settings',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      add: 'Add',
      repeat: 'Repeat',
      confirm: 'Confirm',
      searchPlaceholder: 'Search brand or model…',
      optional: 'Optional',
      none: 'None',
      daysOld: (days, est) => `${est ? '~' : ''}${days}d post-roast`,
      remaining: (g) => `${Math.max(0, Math.round(g))} g left`,
      shotsCount: (n) => (n === 1 ? '1 shot' : `${n} shots`),
    },
    onboarding: {
      welcome: 'Welcome to EspressoDepresso',
      subtitle: 'Offline-first espresso logger built for one-handed speed at the bar.',
      quickSetupTitle: '2-Tap Quick Setup',
      quickSetupDesc: 'Sage / Breville Bambino Plus + Turin DF54',
      quickSetupBtn: 'Use Bambino Plus + DF54',
      orChooseOwn: 'Or pick your own gear',
      loadSampleToggle: 'Include sample beans & brew guides',
      loadSampleDesc: 'Flying Roasters Nightingale, Blackcap, Sleepy Finch Decaf & Andraschko',
      startBrewing: 'Start Brewing',
    },
    logger: {
      title: 'Log Shot',
      selectBean: 'Coffee Bean',
      noActiveBeans: 'No active beans yet',
      addFirstBean: 'Add your first bean',
      prefilledFromLast: 'Auto-filled from last shot',
      prefilledFromRepeat: 'Pre-filled via Repeat',
      draftRestored: 'Unsaved draft restored',
      discardDraft: 'Clear',
      timer: {
        title: '3-Stage Shot Timer',
        start: 'Start Pull',
        resume: 'Resume',
        markPi: 'End Pre-Infusion',
        markFirstDrip: 'First Drip',
        stop: 'Stop Shot',
        reset: 'Reset',
        running: 'Extracting…',
        piRecorded: 'PI',
        dripRecorded: '1st Drip',
        hint: 'Tap Start at button press → tap PI / 1st Drip → Stop',
      },
      fields: {
        grind: 'Grind',
        dose: 'Dose In',
        yield: 'Yield Out',
        ratio: 'Ratio',
        flow: 'Flow',
        basket: 'Basket',
        mode: 'Mode',
        preInfusion: 'Pre-Infusion',
        firstDrip: 'First Drip',
        totalTime: 'Total Time',
        taste: 'Taste Balance',
        texture: 'Body & Notes',
        rating: 'Rating',
        notes: 'Quick Note',
        notesPlaceholder: 'Crema, channeling, milk pairing…',
        forFriend: 'For a friend',
        forFriendHint: 'Excluded from caffeine meter',
      },
      saveShot: 'Save Shot',
      shotSaved: 'Shot logged!',
      coachTitle: 'Next-Shot Dial-In Coach',
      pullAnother: 'Log Another',
      viewBeanTable: 'Bean Table',
      milkHint:
        'Milk mode: Coach caps ratio ≤ 1:2.10 and separates milk stats. Judge taste in the finished milk drink — if an intentional short pull (e.g. 1:1.2–1:2.0) tastes rich & sweet in milk, log Balanced + With Milk (not Sour).',
      openCoachGuide: 'Coach Guide',
    },
    coachGuide: {
      title: 'Dial-In Coach Guide',
      subtitle: 'How roast caps, modifiers, and tasting tags shape your next-shot advice.',
      roastCapsTitle: 'Roast Ratio Caps',
      roastTableAria: 'Roast level target ratio sweet spots and maximum caps',
      roastCols: {
        roast: 'Roast',
        sweetSpot: 'Sweet Spot',
        maxCap: 'Max Cap',
      },
      maxPrefix: 'max',
      decafBadge: 'Decaf (-0.15)',
      decafNote: 'Lowers sweet-spot ceiling and max cap by 0.15 to prevent astringency.',
      milkBadge: 'With Milk (≤ 1:2.10)',
      milkNote: 'Soft-caps ratio around 1:2.10 and separates milk pulls from straight espresso stats.',
      milkLoggingTitle: 'How to Log Milk Shots',
      milkLoggingBody:
        'Always score Taste Balance based on the finished milk cup, not straight espresso intensity. If you intentionally pull tighter (e.g. 1:1.2–1:2.0) for heavier body and it tastes sweet and punchy in milk, log Balanced + With Milk so Coach locks it in as your milk sweet spot. Only log Sour or Bitter if the flaw still cuts through the milk.',
      tagsTitle: 'Tag Effects',
      withMilkHighlightBadge: '≤ 1:2.10',
      tagEffects: {
        'with-milk':
          'Applies a ≤ 1:2.10 soft ratio cap for stronger milk balance and keeps milk pulls in a separate ratio band from espresso sweet-spot stats.',
        astringent:
          'Flags dry over-extraction or channeling. Stops Coach from extending yield (even if sour) and records a personal ratio ceiling.',
        choked:
          'Flags stalled flow. Immediately nudges grind coarser and excludes the shot from clean sweet-spot anchors.',
        gushed:
          'Flags runaway flow. Immediately nudges grind finer and excludes the shot from clean sweet-spot anchors.',
        thin:
          'Notes watery body. Paired with a slow sour pull it flags possible choked channeling; on balanced shots rated ≤ 7, Coach nudges 1 step finer or trims yield by 2–3 g for richer body.',
        syrupy:
          'Notes rich, velvety body. Logged for reference only and never blocks a balanced pull from being a sweet-spot anchor.',
      },
      disambigTitle: 'Sour vs. Astringent Quick Check',
      disambigBody:
        'Sour feels bright and lemony on the sides of your tongue (try extracting slightly more). Astringent feels dry, chalky, or tea-like across the top of your tongue (stop extending—pull back yield or improve puck prep).',
      singleVarTitle: 'Single Variable Rule',
      singleVarBody:
        'Change one lever per shot — grind OR yield OR puck prep — so you always know what fixed the cup.',
    },
    beans: {
      title: 'Bean Library',
      activeTab: 'Active',
      archivedTab: 'Finished',
      addBean: 'Add Bean',
      editBean: 'Edit Bean',
      archive: 'Mark Finished',
      unarchive: 'Reactivate',
      deleteConfirm: 'Delete this bean and all its logged shots?',
      emptyActive: 'No active bags. Add a bean to start dialing in.',
      emptyArchived: 'No finished bags yet. Archived beans keep their recipes forever.',
      sweetSpot: 'Sweet Spot Recipe',
      pinnedRecipe: 'Pinned',
      autoBest: 'Highest Rated',
      pinShot: 'Pin as Sweet Spot',
      pinned: 'Pinned',
      brewGuide: 'Brew Guide',
      viewGuide: 'View Brew Guide',
      guideBadge: 'Guide',
      downloadGuide: 'Download / Print',
      uploadGuide: 'Attach Guide Image',
      removeGuide: 'Remove Guide',
      trendGrind: 'Grind',
      trendTime: 'Time',
      chart: {
        ratioTitle: '1 · Ratio History',
        grindTimeTitle: '2 · Grind & Time',
        targetBand: (lo, hi) => `★ Target ${lo}–${hi}`,
        dialingIn: 'Dialing in…',
        grindAxis: 'GRIND',
        timeAxis: 'TIME',
        bestRatio: 'Best Ratio',
        bestGrind: 'Best Grind',
        bestTime: 'Best Time',
        ariaRatio: 'Brew ratio history chart',
        ariaGrindTime: 'Grind and shot time history chart',
      },
      refTableTitle: 'Fine-Tuning Reference Table',
      tableCols: {
        date: 'Date',
        grind: 'Grind (Δ)',
        doseYield: 'Dose → Yield',
        timing: 'PI / 1st / Total',
        taste: 'Taste',
        rating: '★',
        action: '',
      },
      form: {
        name: 'Bean Name',
        roaster: 'Roaster',
        roastLevel: 'Roast Level',
        decaf: 'Decaf',
        blendNote: 'Origin / Blend (Arabica/Robusta)',
        flavorNotes: 'Flavor Notes',
        bagWeight: 'Bag Weight',
        remainingG: 'Remaining (g)',
        dateType: 'Date on Bag',
        roastDate: 'Roast Date',
        mhdDate: 'Best-Before (MHD)',
        shelfLife: 'MHD Shelf Life',
        months: 'months',
      },
    },
    history: {
      title: 'Recent Shots',
      empty: 'No shots logged yet. Pull your first espresso!',
      filterAll: 'All Beans',
      deleteConfirm: 'Delete this shot?',
      equipment: 'Setup',
      basketMode: 'Basket & Mode',
      doseOut: 'Dose→Out',
      coachTip: 'Dial-In Coach',
      showCoach: 'Coach Tip',
      forFriend: 'Friend',
    },
    gear: {
      title: 'My Setup',
      machine: 'Espresso Machine',
      grinder: 'Grinder',
      searchMachine: 'Search 24+ espresso machines…',
      searchGrinder: 'Search 22+ grinders…',
      addCustomMachine: '+ Custom Machine',
      addCustomGrinder: '+ Custom Grinder',
      specs: {
        portafilter: 'Portafilter',
        brewTemp: 'Brew Temp',
        pressure: 'Pressure',
        maxPi: 'Max Pre-Infusion',
        baskets: 'Baskets',
        dialRange: 'Dial Range',
        stepSize: 'Step Size',
        micronsPerStep: 'µm / Step',
        burrs: 'Burrs',
        trueZero: 'True Zero Offset',
        trueZeroHint: 'Where burrs chirp relative to 0 on your dial',
      },
      quickSelectDefault: 'Quick-select Bambino Plus + DF54',
      saved: 'Equipment saved',
    },
    settings: {
      title: 'Settings',
      language: 'Language / Dil',
      theme: 'Appearance',
      themeSystem: 'System',
      themeLight: 'Light',
      themeDark: 'Dark',
      backupTitle: 'Backup & Export',
      exportJson: 'Export JSON Backup',
      importJson: 'Restore JSON Backup',
      exportCsv: 'Export Shots CSV',
      sampleDataTitle: 'Demo & Data',
      loadSampleBtn: 'Load Sample Setup & Beans',
      clearAllBtn: 'Clear All Local Data',
      clearConfirm: 'Erase all beans, shots, and custom settings from this device?',
      importSuccess: 'Backup restored successfully!',
      importError: 'Invalid backup JSON file.',
      sampleLoaded: 'Sample data loaded!',
      allCleared: 'All local data cleared.',
      offlineBadge: '100% Offline • Stored locally in IndexedDB',
    },
    caffeine: {
      title: 'Caffeine',
      sleepSafe: 'Sleep Safe',
      safeNow: 'Sleep safe now',
      under50By: (time) => `under 50 mg by ${time}`,
      halfLife: '5hr half-life',
      peak: (mg) => `Peak ${mg} mg`,
      dailyLimit: (limit) => `${limit} mg limit`,
      shotsToday: (n) => (n === 1 ? '1 shot today' : `${n} shots today`),
      historyBtn: '16-Week History',
      heatmapTitle: 'Daily Caffeine',
      last16Weeks: 'Last 16 weeks',
      today: 'Today',
      avgDay: 'Avg / Day',
      peakLabel: 'Peak',
      less: 'Less',
      more: 'More',
      statuses: {
        clear: 'Clear / Decaf',
        warming: 'Just warming up',
        zone: 'In the zone',
        caffeinated: 'Fully caffeinated',
        high: 'Near daily limit',
      },
    },
    enums: {
      roast: {
        light: 'Light',
        medium: 'Medium',
        'medium-dark': 'Medium-Dark',
        dark: 'Dark',
        omni: 'Omniroast',
      },
      basket: {
        '2-cup': '2-Cup',
        '1-cup': '1-Cup',
        'dual-wall': 'Dual-Wall',
      },
      mode: {
        manual: 'Manual',
        preset: 'Auto Preset',
      },
      taste: {
        sour: 'Sour / Under',
        balanced: 'Balanced / Sweet',
        bitter: 'Bitter / Over',
      },
      tag: {
        thin: 'Thin',
        syrupy: 'Syrupy',
        astringent: 'Astringent',
        choked: 'Choked',
        gushed: 'Gushed',
        'with-milk': 'With Milk',
      },
    },
  },
  tr: {
    appName: 'EspressoDepresso',
    tagline: 'Hızlı Espresso Kalibrasyon Günlüğü',
    nav: {
      log: 'Kayıt',
      beans: 'Çekirdek',
      history: 'Geçmiş',
      gear: 'Ekipman',
      settings: 'Ayarlar',
    },
    common: {
      save: 'Kaydet',
      cancel: 'İptal',
      delete: 'Sil',
      edit: 'Düzenle',
      close: 'Kapat',
      add: 'Ekle',
      repeat: 'Tekrarla',
      confirm: 'Onayla',
      searchPlaceholder: 'Marka veya model ara…',
      optional: 'İsteğe bağlı',
      none: 'Yok',
      daysOld: (days, est) => `Kavrum ${est ? '~' : ''}${days} gün`,
      remaining: (g) => `${Math.max(0, Math.round(g))} g kaldı`,
      shotsCount: (n) => `${n} shot`,
    },
    onboarding: {
      welcome: "EspressoDepresso'ya Hoş Geldin",
      subtitle: 'Bar başında tek elle 10 saniyede kayıt için çevrimdışı espresso günlüğü.',
      quickSetupTitle: '2 Dokunuşla Hızlı Kurulum',
      quickSetupDesc: 'Sage / Breville Bambino Plus + Turin DF54',
      quickSetupBtn: 'Bambino Plus + DF54 Seç',
      orChooseOwn: 'Veya kendi ekipmanını seç',
      loadSampleToggle: 'Örnek çekirdekler ve demleme rehberleri ekle',
      loadSampleDesc: 'Flying Roasters Nightingale, Blackcap, Sleepy Finch Decaf & Andraschko',
      startBrewing: 'Demlemeye Başla',
    },
    logger: {
      title: 'Shot Kaydet',
      selectBean: 'Kahve Çekirdeği',
      noActiveBeans: 'Henüz aktif çekirdek yok',
      addFirstBean: 'İlk çekirdeğini ekle',
      prefilledFromLast: 'Son shot verileriyle dolduruldu',
      prefilledFromRepeat: 'Tekrarla ile dolduruldu',
      draftRestored: 'Kaydedilmemiş taslak geri yüklendi',
      discardDraft: 'Temizle',
      timer: {
        title: '3 Aşamalı Shot Kronometresi',
        start: 'Başlat',
        resume: 'Devam Et',
        markPi: 'Ön Demleme Bitti',
        markFirstDrip: 'İlk Damla',
        stop: 'Durdur',
        reset: 'Sıfırla',
        running: 'Akış sürüyor…',
        piRecorded: 'ÖD',
        dripRecorded: 'İlk Damla',
        hint: 'Tuşa basınca Başlat → Ön Demleme / İlk Damla → Durdur',
      },
      fields: {
        grind: 'Öğütüm',
        dose: 'Doz',
        yield: 'Çıktı',
        ratio: 'Oran',
        flow: 'Akış',
        basket: 'Sepet',
        mode: 'Mod',
        preInfusion: 'Ön Demleme',
        firstDrip: 'İlk Damla',
        totalTime: 'Toplam Süre',
        taste: 'Tat Dengesi',
        texture: 'Gövde & Durum',
        rating: 'Puan',
        notes: 'Kısa Not',
        notesPlaceholder: 'Krema, kanallanma, süt uyumu…',
        forFriend: 'Misafir için',
        forFriendHint: 'Kafein sayacına eklenmez',
      },
      saveShot: 'Shot Kaydet',
      shotSaved: 'Shot kaydedildi!',
      coachTitle: 'Sonraki Shot Önerisi',
      pullAnother: 'Yeni Shot',
      viewBeanTable: 'Çekirdek Tablosu',
      milkHint:
        'Sütlü mod: Coach oranı ≤ 1:2.10 ile sınırlar ve sütlü istatistikleri ayırır. Tadı sütlü fincana göre puanlayın — daha yoğun gövde için bilerek kısa (ör. 1:1.2–1:2.0) çektiğiniz shot sütte tatlıysa Ekşi değil Dengeli + Sütlü seçin.',
      openCoachGuide: 'Coach Rehberi',
    },
    coachGuide: {
      title: 'Dial-In Coach Rehberi',
      subtitle: 'Kavrum sınırları, modlar ve tadım etiketleri sonraki shot önerisini nasıl şekillendirir?',
      roastCapsTitle: 'Kavrum Oran Sınırları',
      roastTableAria: 'Kavrum derecesine göre ideal oran aralıkları ve maksimum sınırlar',
      roastCols: {
        roast: 'Kavrum',
        sweetSpot: 'Tatlı Nokta',
        maxCap: 'Maks. Sınır',
      },
      maxPrefix: 'maks.',
      decafBadge: 'Decaf (-0.15)',
      decafNote: 'Burukluğu önlemek için ideal üst sınırı ve maksimum oranı 0.15 düşürür.',
      milkBadge: 'Sütlü (≤ 1:2.10)',
      milkNote: 'Oranı ~1:2.10 ile sınırlar ve sütlü shotları sade espresso istatistiklerinden ayırır.',
      milkLoggingTitle: 'Sütlü Shot Nasıl Kaydedilir?',
      milkLoggingBody:
        'Tat Dengesini sade espressonun sertliğine göre değil, sütlü fincandaki son tada göre seçin. Daha yoğun gövde için bilerek kısa (ör. 1:1.2–1:2.0) çekip sütte tatlı ve dolgun bulduysanız Dengeli + Sütlü işaretleyin; böylece Coach bunu sütlü tatlı noktanız olarak korur. Sadece sütün içinden bile keskin ekşilik veya acılık geliyorsa Ekşi / Acı seçin.',
      tagsTitle: 'Etiket Etkileri',
      withMilkHighlightBadge: '≤ 1:2.10',
      tagEffects: {
        'with-milk':
          'Sütte dengeli ve baskın tat için ≤ 1:2.10 esnek oran sınırı uygular; sütlü shotları sade espresso tatlı noktasından ayrı bantta tutar.',
        astringent:
          'Kuru fazla ekstraksiyon veya kanallanmayı işaretler. Ekşi olsa bile çıktıyı uzatmayı durdurur ve kişisel oran tavanı kaydeder.',
        choked:
          'Tıkanan akışı bildirir. Öğütümü hemen kalınlaştırmaya yönlendirir ve shotı temiz tatlı nokta referanslarından hariç tutar.',
        gushed:
          'Kontrolsüz hızlı akışı bildirir. Öğütümü hemen inceltmeye yönlendirir ve shotı temiz tatlı nokta referanslarından hariç tutar.',
        thin:
          'İnce gövdeyi not eder. Yavaş ve ekşi shotlarda olası kanallanmaya işaret eder; puanı ≤ 7 olan dengeli shotlarda daha yoğun gövde için 1 adım inceltme veya çıktıyı 2–3 g kısaltma önerir.',
        syrupy:
          'Yoğun, kadifemsi gövdeyi not eder. Sadece referans amaçlıdır; dengeli bir shotın tatlı nokta olmasını engellemez.',
      },
      disambigTitle: 'Ekşi vs. Buruk Hızlı Kontrol',
      disambigBody:
        'Ekşilik dilin yanlarında parlak, limonumsu hissedilir (ekstraksiyonu biraz artırmayı deneyin). Burukluk dilin üstünde kuru, çay gibi bir his bırakır (çıktıyı uzatmayı bırakın—çıktıyı düşürün veya puck hazırlığını iyileştirin).',
      singleVarTitle: 'Tek Değişken Kuralı',
      singleVarBody:
        'Her shotta yalnızca bir değişkeni değiştirin — öğütüm VEYA çıktı VEYA puck hazırlığı — böylece fincanı neyin düzelttiğini net görürsünüz.',
    },
    beans: {
      title: 'Çekirdek Kütüphanesi',
      activeTab: 'Aktif',
      archivedTab: 'Bitenler',
      addBean: 'Çekirdek Ekle',
      editBean: 'Çekirdeği Düzenle',
      archive: 'Bitti Olarak İşaretle',
      unarchive: 'Yeniden Aktif Et',
      deleteConfirm: 'Bu çekirdek ve tüm shot kayıtları silinsin mi?',
      emptyActive: 'Aktif paket yok. Kalibrasyona başlamak için çekirdek ekle.',
      emptyArchived: 'Henüz biten paket yok. Arşivlenen çekirdeklerin reçeteleri saklanır.',
      sweetSpot: 'Tatlı Nokta Reçetesi',
      pinnedRecipe: 'Sabitlendi',
      autoBest: 'En Yüksek Puanlı',
      pinShot: 'Tatlı Nokta Olarak Sabitle',
      pinned: 'Sabitli',
      brewGuide: 'Demleme Rehberi',
      viewGuide: 'Demleme Rehberini Aç',
      guideBadge: 'Rehber',
      downloadGuide: 'İndir / Yazdır',
      uploadGuide: 'Rehber Görseli Ekle',
      removeGuide: 'Rehberi Kaldır',
      trendGrind: 'Öğütüm',
      trendTime: 'Süre',
      chart: {
        ratioTitle: '1 · Oran Geçmişi',
        grindTimeTitle: '2 · Öğütüm & Süre İlişkisi',
        targetBand: (lo, hi) => `★ Hedef ${lo}–${hi}`,
        dialingIn: 'Kalibre ediliyor…',
        grindAxis: 'ÖĞÜTÜM',
        timeAxis: 'SÜRE',
        bestRatio: 'En İyi Oran',
        bestGrind: 'En İyi Öğütüm',
        bestTime: 'En İyi Süre',
        ariaRatio: 'Oran geçmişi grafiği',
        ariaGrindTime: 'Öğütüm ve süre geçmişi grafiği',
      },
      refTableTitle: 'İnce Ayar Referans Tablosu',
      tableCols: {
        date: 'Tarih',
        grind: 'Öğütüm (Δ)',
        doseYield: 'Doz → Çıktı',
        timing: 'ÖD / İlk / Toplam',
        taste: 'Tat',
        rating: '★',
        action: '',
      },
      form: {
        name: 'Çekirdek Adı',
        roaster: 'Kavurucu',
        roastLevel: 'Kavrum Derecesi',
        decaf: 'Kafeinsiz (Decaf)',
        blendNote: 'Köken / Harman (Arabica/Robusta)',
        flavorNotes: 'Tadım Notları',
        bagWeight: 'Paket Ağırlığı',
        remainingG: 'Kalan (g)',
        dateType: 'Paket Üzerindeki Tarih',
        roastDate: 'Kavrum Tarihi',
        mhdDate: 'Tavsiye Edilen Tüketim (MHD/TETT)',
        shelfLife: 'Raf Ömrü',
        months: 'ay',
      },
    },
    history: {
      title: 'Son Shotlar',
      empty: 'Henüz kayıtlı shot yok. İlk espressonu kaydet!',
      filterAll: 'Tüm Çekirdekler',
      deleteConfirm: 'Bu shot kaydı silinsin mi?',
      equipment: 'Ekipman',
      basketMode: 'Sepet & Mod',
      doseOut: 'Doz→Çıktı',
      coachTip: 'Kalibrasyon Önerisi',
      showCoach: 'Koç Önerisi',
      forFriend: 'Misafir',
    },
    gear: {
      title: 'Ekipmanım',
      machine: 'Espresso Makinesi',
      grinder: 'Öğütücü',
      searchMachine: '24+ espresso makinesi içinde ara…',
      searchGrinder: '22+ öğütücü içinde ara…',
      addCustomMachine: '+ Özel Makine',
      addCustomGrinder: '+ Özel Öğütücü',
      specs: {
        portafilter: 'Portafiltre',
        brewTemp: 'Demleme Sıcaklığı',
        pressure: 'Basınç',
        maxPi: 'Maks. Ön Demleme',
        baskets: 'Sepetler',
        dialRange: 'Kadro Aralığı',
        stepSize: 'Adım Aralığı',
        micronsPerStep: 'µm / Adım',
        burrs: 'Bıçaklar',
        trueZero: 'Gerçek Sıfır (True Zero)',
        trueZeroHint: 'Bıçakların sürttüğü noktanın 0’a göre farkı',
      },
      quickSelectDefault: 'Hızlı Seç: Bambino Plus + DF54',
      saved: 'Ekipman kaydedildi',
    },
    settings: {
      title: 'Ayarlar',
      language: 'Dil / Language',
      theme: 'Görünüm',
      themeSystem: 'Sistem',
      themeLight: 'Açık',
      themeDark: 'Koyu',
      backupTitle: 'Yedekleme & Dışa Aktarma',
      exportJson: 'JSON Yedeği İndir',
      importJson: 'JSON Yedeği Yükle',
      exportCsv: 'Shotları CSV İndir',
      sampleDataTitle: 'Örnek & Veri Yönetimi',
      loadSampleBtn: 'Örnek Kurulum & Çekirdekleri Yükle',
      clearAllBtn: 'Tüm Yerel Verileri Sil',
      clearConfirm: 'Bu cihazdaki tüm çekirdekler, shotlar ve ayarlar silinsin mi?',
      importSuccess: 'Yedek başarıyla geri yüklendi!',
      importError: 'Geçersiz yedek JSON dosyası.',
      sampleLoaded: 'Örnek veriler yüklendi!',
      allCleared: 'Tüm yerel veriler temizlendi.',
      offlineBadge: '%100 Çevrimdışı • Cihazda IndexedDB ile saklanır',
    },
    caffeine: {
      title: 'Kafein',
      sleepSafe: 'Uyku Güvenli',
      safeNow: 'Uyku için uygun',
      under50By: (time) => `${time} itibarıyla 50 mg altı`,
      halfLife: '5 saat yarılanma',
      peak: (mg) => `Zirve ${mg} mg`,
      dailyLimit: (limit) => `${limit} mg limit`,
      shotsToday: (n) => `Bugün ${n} shot`,
      historyBtn: '16 Haftalık Geçmiş',
      heatmapTitle: 'Günlük Kafein',
      last16Weeks: 'Son 16 hafta',
      today: 'Bugün',
      avgDay: 'Günlük Ort.',
      peakLabel: 'Zirve',
      less: 'Az',
      more: 'Çok',
      statuses: {
        clear: 'Temiz / Decaf',
        warming: 'Yeni başlıyor',
        zone: 'İdeal düzeyde',
        caffeinated: 'Tam kafeinli',
        high: 'Günlük limite yakın',
      },
    },
    enums: {
      roast: {
        light: 'Açık',
        medium: 'Orta',
        'medium-dark': 'Orta-Koyu',
        dark: 'Koyu',
        omni: 'Omniroast',
      },
      basket: {
        '2-cup': 'Çift (2-Cup)',
        '1-cup': 'Tek (1-Cup)',
        'dual-wall': 'Basınçlı',
      },
      mode: {
        manual: 'Manuel',
        preset: 'Otomatik',
      },
      taste: {
        sour: 'Ekşi / Az',
        balanced: 'Dengeli / Tatlı',
        bitter: 'Acı / Fazla',
      },
      tag: {
        thin: 'İnce Gövde',
        syrupy: 'Şurupsu',
        astringent: 'Buruk',
        choked: 'Tıkandı',
        gushed: 'Çok Hızlı',
        'with-milk': 'Sütlü',
      },
    },
  },
};
