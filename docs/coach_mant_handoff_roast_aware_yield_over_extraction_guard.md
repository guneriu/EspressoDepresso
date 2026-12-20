# Handoff: Roast-Aware Yield Ceiling & Over-Extraction Guard (`espressodepresso` Coach)

**Hedef Modül:** Dial-in Coach / Shot Recommendation Engine  
**Öncelik:** Yüksek (Yanlış yönlendirme ve tat teşhisi çelişkisini giderir)  
**Bağlam:** `espressodepresso` uygulaması (Add Bean + Shot Logger + Coach)

---

## 1. Problem Description (Detaylı Problem Tanımı)

Mevcut Coach mantığı, kullanıcı shot için **"ekşi (sour)"** veya **"tatlılık eksik (lacks sweetness)"** geri bildirimi verdiğinde, mevcut ekstraksiyon oranından (`yield / dose`) ve çekirdeğin kavrum derecesinden (`roast_level`) bağımsız olarak **çıktıyı uzatmayı (+2g / +3g yield)** önermektedir.

Bu koşulsuz öneri gerçek demleme fiziğiyle ve toplanan gerçek shot verileriyle çelişmektedir:

1. **Çan Eğrisi Gerçeği (Ekşi → Tatlı → Acı/Buruk):**  
   Espresso ekstraksiyonu doğrusal değildir. İlk fazda asitler (ekşi), ikinci fazda şekerler (tatlı), üçüncü fazda ise tanenler ve ağır bileşikler (acı/buruk — *astringency*) çözünür. Çekirdekteki çözünebilir şekerler tükendikten sonra çıktıyı +2 g daha uzatmak tatlılık eklemez; aksine gövdeyi sular ve fincana kurutucu/buruk bir bitiş ekler.
2. **Kavrum Derecesine Bağlı Çözünürlük (Roast Solubility):**  
   Koyu kavrum çekirdekler daha gözeneklidir ve çok hızlı çözünür; bu nedenle 3. faza (over-extraction / burukluk) çok daha düşük oranlarda geçerler. Açık/orta kavrumlar ise daha yüksek oranları tolere eder.
3. **Sour-Bitter / Astringency Confusion (Tat Karmaşası):**  
   Kullanıcı bir çekirdekte kavrum tavanını aştığında (ör. Medium-Dark bir çekirdekte `1:2.49`), son damlalardan gelen kuru/buruk his tatlılığı örter. Kullanıcı bu rahatsız edici tadı sıkça *"hafif ekşi"* olarak etiketler. Coach bu durumda tekrar *"+2 g uzat"* önerirse, kullanıcıyı daha derin bir over-extraction döngüsüne iter.

### Gerçek Veri Kanıtı (54 mm Sage Bambino Plus + DF54 Logları)
* **Dark (`Miscela Italia`):** `1:2.03 – 1:2.06` → **8/10 (Balanced)**. `1:2.17` ve `1:2.36` → **Bitter / Astringent**.
* **Medium-Dark (`Blackcap Espresso`):** `1:2.00` → **Sour**. `1:2.14 – 1:2.28` → **7/10 (Balanced)**. `1:2.35` ve `1:2.74` → **Astringent**.
* **Medium-Dark (`Coffee Circle Apas`):** `1:2.33` (17.2 g → 40 g) → **7/10 (Balanced)**. `1:2.49` (16.9 g → 42 g) → **5/10 (Sour/Astringent confusion)**.
* **Medium (`19grams Wild At Heart`):** Kafe referansı `1:2.06` (sütlü için yoğun, sade espressoda hafif ekşi). Sade/Americano için tatlı nokta `1:2.25 – 1:2.45`; burukluk riski `1:2.50+`.

---

## 2. Önerilen Çözüm: Roast-Aware Ratio Caps

Coach, çıktı uzatma önerisi yapmadan önce mevcut oranı (`current_ratio = yield_g / dose_g`) çekirdeğin kavrum derecesine göre tanımlanan **Güvenli Aralık** ve **Tavan Oran (Cap)** ile karşılaştırmalıdır.

### Kavrum Bazlı Oran Tablosu (Default Baseline)

| Roast Level | Safe Sweet-Spot Band | Yield Extension Cap (`max_safe_ratio`) | Over-Extraction / Astringency Risk |
| :--- | :---: | :---: | :---: |
| **Dark** | `1:1.80 – 1:2.10` | **`2.15`** | `>= 2.15` |
| **Medium-Dark** | `1:2.00 – 1:2.35` | **`2.35`** | `>= 2.40` |
| **Medium** | `1:2.10 – 1:2.45` | **`2.50`** | `>= 2.55` |
| **Omniroast** | `1:2.20 – 1:2.55` | **`2.60`** | `>= 2.65` |
| **Light** | `1:2.40 – 1:3.00` | **`3.00`** | `>= 3.10` |

**Modifiye Ediciler (Modifiers):**
* **`is_decaf == true`:** Kafeinsiz çekirdekler daha kırılgan ve yüksek çözünürlüklü olduğu (fazla ince toz / fines ürettiği) için `max_safe_ratio` değerinden **`-0.15`** düşülmelidir.
* **`drink_type == milk` (Cappuccino / Latte / Flat White):** Hedef oran tavanı süt dengesi için **`2.10`** civarında yumuşak sınırlandırılmalıdır (kullanıcı özellikle uzun shot istemedikçe).

---

## 3. Güncellenmiş Coach Karar Ağacı (Decision Logic)

### Senaryo A: Kullanıcı `Sour` veya `Lacks Sweetness` Seçti
1. **`current_ratio < max_safe_ratio` (Tavanın Altında):**
   * *Aksiyon:* Çıktıyı **+2g ila +3g** uzatmak güvenlidir (ancak önerilen yeni oran `max_safe_ratio` değerini aşmamalıdır).
   * *Ek Kontrol:* Eğer süre çok kısaysa (`< 24 sn`), çıktıyı uzatmak yerine önce **öğütümü inceltmeyi** önceliklendir.
2. **`current_ratio >= max_safe_ratio` (Tavan Aşıldı veya Tavanda):**
   * *Kural:* **KESİNLİKLE çıktıyı uzatma önerme.**
   * *Aksiyon (Öncelik Sırasıyla):*
     1. **Tat Karmaşası Uyarısı (Disambiguation):** Kullanıcıya *"Bu kavrum için oran tavanındasın (`1:X`). Hissedilen tat dil yanlarında limonumsu ekşilik mi, yoksa dil üstünde kuru/buruk (çay gibi) bir his mi?"* uyarısı göster.
     2. Eğer gerçek ekşilikse: Öğütümü **0.5 tık incelt**, **grup/portafiltre ön ısıtmasını** artır veya **pre-infusion süresini +1–2 sn** uzat.
     3. Eğer kuruluk/burukluksa: Öğütümü değiştirmeden **çıktıyı 2–3 g kısalt**.

### Senaryo B: Kullanıcı `Astringent / Dry` (Buruk / Kuru) Seçti
1. **`current_ratio` üst banda yakın veya üstündeyse:**
   * *Aksiyon:* Öğütüme dokunmadan önce **çıktıyı 2–4 g kısalt** ve dozu sabit tut (düşük dozun oranı yapay olarak yükselttiğini hatırlat).
2. **`current_ratio` düşük ama yine de buruksa:**
   * *Aksiyon:* **Kanallanma (Channeling)** uyarısı ver (WDT, düz tamp, puck bütünlüğü kontrolü).

### Senaryo C: Kullanıcı `Bitter / Harsh` Seçti
1. Süre uzunsa (`> 33–35 sn`): Öğütümü kalınlaştır.
2. Süre normalse (`26–32 sn`): Çıktıyı **2–3 g kısalt** veya pre-infusion süresini azalt.

---

## 4. Antigravity ile Ekstra Akıl Yürütme (Open Questions & Edge Cases)

Entegrasyon sırasında mimari ve UX açısından şu noktalar üzerinde ayrıca düşünülmesi gerekiyor:

1. **Doz Sapması (Dose Drift) Algılama:**  
   Kullanıcının önceki shot'ı `17.2 g → 40 g (1:2.33)` iken bir sonraki shot'ı `16.9 g → 42 g (1:2.49)` olduğunda, sorun öğütüm değil **doz düşüşü + geç durdurma** kombinasyonudur. Coach geçmiş 2–3 shot'ı kıyaslayıp *"Son shot'ta dozun 0.3 g düşüp çıktın 2 g uzamış; öğütümü değiştirmeden önceki doz/çıktına dön"* diyebilmeli mi?
2. **Taze Kavrum (Degassing) Etkisi:**  
   `roast_date` verisi zaten `Add Bean` ekranında tutuluyor. Çekirdek `< 7 gün` ise gaz çıkışı akışı yavaşlatıp ekşilik yaratabilir; Coach bunu bir bağlam notu olarak eklemeli mi?
3. **Kişiselleştirilmiş Tavan (Adaptive Cap):**  
   Kullanıcının kendi yüksek puanlı (`>= 7/10`, `Balanced`) ve `Astringent` etiketli shot loglarından zamanla o çekirdek veya kavrum için dinamik bir `personal_max_ratio` öğrenilebilir mi?
4. **UI / Coach Mesaj Tonu:**  
   Öneriler her seferinde **"Tek Değişken Kuralı"na** (Single Variable Rule) sadık kalmalı; kullanıcıya aynı anda hem öğütüm hem doz hem çıktı değiştirtmemeli.

---

## 5. Kabul Kriterleri ve Test Senaryoları (Acceptance Criteria)

* **Test 1 (Güvenli Uzatma):** `roast: Medium`, `dose: 17.2g`, `yield: 35g (1:2.03)`, `time: 28s`, `taste: Sour`  
  → **Beklenen:** Ratio (`2.03`) < Cap (`2.50`). Coach, çıktıyı **38–40 g** bandına uzatmayı önerir.
* **Test 2 (Tavan Koruması — Apas Vakası):** `roast: Medium-Dark`, `dose: 16.9g`, `yield: 42g (1:2.49)`, `time: 29s`, `taste: Sour`  
  → **Beklenen:** Ratio (`2.49`) >= Cap (`2.35`). Coach **kesinlikle +2 g uzat demez**; bunun yerine *sour/astringency* ayrımı sorar, çıktıyı `38–40 g` bandına çekmeyi veya sıcaklık/öğütüm kontrolünü önerir.
* **Test 3 (Dark Roast Koruması):** `roast: Dark`, `dose: 17.0g`, `yield: 37g (1:2.18)`, `time: 27s`, `taste: Bitter/Astringent`  
  → **Beklenen:** Ratio (`2.18`) >= Cap (`2.15`). Coach öğütümü kalınlaştırmadan önce çıktıyı **34–35 g** (`~1:2.0`) bandına çekmeyi önerir.
* **Test 4 (Decaf Modifikasyonu):** `roast: Medium-Dark`, `is_decaf: true`, `yield/dose: 2.25`, `taste: Sour`  
  → **Beklenen:** Decaf cap (`2.35 - 0.15 = 2.20`) aşıldığı için çıktı uzatma önerilmez; kanallanma ve ince toz (fines) uyarısı verilir.