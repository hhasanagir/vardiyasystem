# VardiyaOS — Profesyonel Akıllı Vardiya Planlama: Analiz ve Teknik Yol Haritası

> Durum: **Faz 1–4 uygulandı; Faz 5–6 için onay bekleniyor.**
> Bu doküman mevcut mimarinin analizini, uygulanan aşamaların kapsamını ve kalan adımları sunar.
> Hiçbir gerçek personel/kadro verisi otomatik değiştirilmez; sahte veri üretilmez.

---

## 0. Yönetici Özeti

Sistemde **iki paralel planlama yüzeyi** ve **tek bir yetkili coverage motoru** var. Mevcut 409 hatası bir kod hatası değil; **personel yetkinlik verisi + kadro kapasitesi** ile **coverage kapısının taslak yazımına uygulanması**nın birleşimidir.

Hedef mimari üç ilkeye dayanır:

1. **Taslak üretimi ile kesinleştirme/onaylama ayrılır.** Coverage ve güvenlik kapıları *kesinleştirme* (publish/approve) aşamasında korunur; *taslak yazımı* (generate/apply) eksik kadroyla da yapılabilir.
2. **Sahte veri yok.** Boş slotlar boş kalır, sahte personel/yetkinlik üretilmez, dolu gösterilmez.
3. **Tek doğruluk kaynağı.** Coverage tek motordan (`CoverageEngine`) gelir; tüm yüzeyler aynı hesabı kullanır.

---

## 1. Mevcut Durum (kanıta dayalı)

### 1.1 Kök neden: 775 gereksinim → 60 atama

| Ölçü | Değer |
|---|---|
| Aylık gereksinim (25 cihaz-vardiya × 31 gün) | **775 slot** (496 teknisyen + 279 yardımcı) |
| Auto-generator önizlemesi | **60 atama** (hepsi teknisyen) |
| Üretilemeyen | 705–712 uyarı: "uygun personel bulunamadı" |
| `generate/apply` | **409** — "gerekli 775, karşılanan 60" |

**Neden:** 8 MR cihazının tamamı `MR_CERTIFIED` istiyor; 31 teknisyenden yalnızca **5**'i, 13 yardımcıdan **0**'ı bu yetkinliğe sahip. 24 teknisyen ve 13 yardımcının `skills`/`deviceSkills` alanı boş. 60 ≈ 5 sertifikalı teknisyen × ~3 vardiya/hafta (40s ÷ 12s).

**İkinci katman:** Yetkinlik verisi düzeltilse bile kadro saat bazında yetersiz:
- Aylık talep ≈ 9.114 adam-saat; 44 kişilik arz üst sınırı ≈ 8.624 saat.
- Yardımcı özelinde: talep 3.162 saat, 13 kişi ≈ 2.548 saat → ~+4–5 yardımcı gerekir.

> Sonuç: **Personel eksikliği beklenen bir durumdur.** Sistem bunu *engel* değil, *görünür eksik kadro* olarak yönetmeli. Kod veya sahte kayıtla kapatılmayacak.

### 1.2 İki paralel planlama yüzeyi

| Yüzey | Rota | Güçlü yön | Eksik |
|---|---|---|---|
| **DDD Workspace** | `/app/schedules/:unitId/:year/:month` | Signal store, workflow (draft→review→approve→publish), versiyonlama, approval/fairness/conflict panelleri, `/schedules-ddd` API | Grid'de düzenleme/drag-drop/quick-assign yok; `assignment-editor`/`assignment-cell` klasörleri boş; coverage paneli bilinçli nötr |
| **PlanPage (legacy)** | `/app/mr-plan`, `/app/bt-plan`, ... | Drag-drop, quick-assign, aylık toplu atama, cihaz kapatma, KPI şeridi, boş-slot vurgusu | Monolitik (~1900 satır), `/schedules` legacy API, workflow/versiyon ayrımı zayıf |

### 1.3 Coverage ve kapılar (tek motor)

- **Motor:** `CoverageEngine.evaluateCoverage` — cihaz × gün × vardiya tanımı; her tanım için `required = 1`; **ilgili personel katmanında 0 kişi varsa slot "gerekli" sayılmaz** (L72–73). Yetkinlik (skills) coverage'da **okunmaz**; yalnızca headcount.
- **Kapı konumları:**
  - `generate/apply` → toplam coverage < gerekli ise **409** (bu, taslağı da engelliyor — asıl sorun).
  - `validateSchedule` → under-coverage = `COVERAGE_MISSING` **HARD** ihlal.
  - Legacy `publish` → coverage < gerekli ise **400**.
  - DDD `publish` → herhangi bir hard violation (coverage dahil) → **409**.
- `Assignment` üzerinde `isConfirmed` (hiç `true` yapılmıyor) ve `source: AssignmentSource` (`auto_generated` mevcut ama generator `createMany`'de set etmiyor; default `manual`) alanları **var** — köken ayrımı için hazır zemin.

---

## 2. Hedef Tasarım: Kısmi Taslak Planlama

### 2.1 Davranış

1. `generate` (preview): mevcut personelle doldurulabilen atamaları + **coverage özeti** (gerekli / doldurulan / boş / katman bazında) döndürür. Veri yazmaz.
2. `generate/apply`: doldurulabilen gerçek atamaları **taslağa** yazar. Eksik slot yazılmaz, dolu gösterilmez. Yanıt: `{ created, skipped, coverage, partial }`.
3. **Kesinleştirme değişmez:** `validate` under-coverage'ı hard ihlal olarak raporlar; `publish`/`approve` coverage tamamlanmadan **geçmez**. Böylece kısmi çizelge asla otomatik "kesinleşmiş/onaylanmış" sayılmaz.
4. **Köken ayrımı:** generator atamaları `source = auto_generated`, `isConfirmed = false`. Bunlar taslak; kesinleştirme publish ile olur.

### 2.2 Kritik ilke

> Coverage kapısı **kaldırılmıyor**, **taşınıyor**: taslak yazımından (apply) çıkar; kesinleştirmede (validate→publish) aynen kalır. Publish zaten coverage'ı zorunlu kılıyor; dolayısıyla finalizasyon güvenliği azalmaz.

### 2.3 Geriye dönük uyumluluk

`ApplyGeneratedScheduleDto`'ya opsiyonel `requireFullCoverage?: boolean` (varsayılan `false`) eklenir. Eski "tam coverage zorunlu" davranışı isteyen çağrı `true` verir. Varsayılan yeni davranış = kısmi taslak.

---

## 3. Aşamalı Yol Haritası (her aşama ayrı PR + ayrı onay)

### Faz 1 — Backend: Kısmi taslak apply + coverage özeti (öncelikli)
**Amaç:** 409'u *taslak* aşamasında kaldır, *finalize* aşamasında koru.

Değişecek dosyalar:
- `backend/src/modules/schedules/schedule-auto-generator.service.ts` (`apply` L689–722): under-coverage throw'unu kaldır; `toCreate` her durumda yaz; `source:'auto_generated'`, `isConfirmed:false`; `coverage` + `partial` döndür. `preview` (L82+) coverage özeti döndürsün.
- `backend/src/modules/schedules/dto/generate-schedule.dto.ts`: `requireFullCoverage?`.
- `backend/src/modules/schedules/__tests__/5c28-apply-coverage-gate.spec.ts`: yeni davranışa göre güncelle (kısmi yazım + coverage özeti + publish'in hâlâ blokladığı).
- Yeni test: eksik personel/yetkinlik senaryosu (kısmi yazım, sahte satır yok).

**Değişmeyecek:** `schedule-validation.service.ts` coverage hard ihlalleri, `schedules-workflow.service.ts` publish coverage kapısı, `schedule-application.service.ts` DDD publish gate.

Kabul kriteri: kısmi plan taslak olarak yazılır; coverage özeti döner; `validate`/`publish` eksik kadroyu bloklar; hiçbir sahte satır yok.

### Faz 2 — Backend: Kapasite / coverage raporlama API'si
**Durum: ✅ uygulandı (salt-okunur; şema/motor semantiği değişmedi).**

**Amaç:** Üst panel için tek kaynaklı metrikler.

- `ScheduleCapacityService` (`services/schedule-capacity.service.ts`), yetkili `ScheduleCoverageService`/`CoverageEngine` sonucunu **yeniden kullanır** (semantik değişmez) ve üzerine raporlama ekler:
  - `tiers[]`: katman (teknisyen/yardımcı/süpervizör) bazında `personnelCount`, `requiredSlots`, `filledSlots`, `emptySlots`, `coveragePercent`, nominal `capacityHours`, `assignedHours`, `assignedShifts`, `utilizationPercent`.
  - `personnel[]`: kişi başı aylık vardiya/saat + `hasCompetencyData`; ayrıca Faz 4 düzenleyicisi için ham `skills`, `deviceSkills` ve iyimser kilitleme `version` alanları.
  - `competency`: cihaz `requiredSkills` vs gerçekten yetkin personel (sahte/otomatik yetkinlik yok).
  - `totals`: gerekli/dolu/boş slot, coverage %, kapasite/atanan saat.
- Yeni salt-okunur uç: `GET /schedules-ddd/:id/capacity` (VIEWER+, `schedule.read`, `@UnitScope` schedule/id). Legacy controller'a **eklenmedi** (DDD Workspace hedef yüzey; legacy constructor/test churn'ünden kaçınıldı).
- Frontend: `capacity.models.ts` + `ScheduleApiService.getCapacity()` (Faz 3 tüketimi için hazır).
- Test: `faz2-capacity-report.spec.ts` (yetersiz kapasite senaryosu dahil) + `faz2-capacity-route.spec.ts` (yetki/kapsam, salt-okunur).

### Faz 3 — Frontend: Profesyonel çizelge ekranı
**Durum: ✅ ilk kapsam uygulandı (DDD Workspace üzerine kapasite/KPI paneli).**

- Yeni `Kapasite` sekmesi (`app-capacity-panel`) doğrudan Faz 2'nin tek kaynaklı `GET /schedules-ddd/:id/capacity` ucunu tüketir; istemcide coverage/kapasite hesabı **yapılmaz**.
- Gösterilenler: kapsama %, gerekli/dolu/boş slot, personel sayısı, atanan/kapasite saat; katman bazında kadro/gerekli/dolu/boş/kapsama/doluluk; yetkinlik açığı (cihaz talebi vs gerçek sahip); kişi başı aylık vardiya/saat ve "yetkinlik var/yok" durumu.
- Rapor, plan kimliği ve sürüm değiştiğinde (generate/validate/düzenleme) effect ile otomatik yenilenir; istek sırası sayaçla korunur.
- Saf sunum yardımcıları (`capacity-view.mapper.ts`) ayrı test edilir (8 test).

**Kalan (ayrı PR/onay):** grid düzenleme + drag-drop + quick-assign + aylık atama, sabit sol personel, cihaz/birim filtreleri, boş slot ve izin overlay, tek-adım undo. Bunlar coverage motorunu değiştirmeden taşınacaktır.

### Faz 4 — Personel yetkinlik yönetimi
**Durum: ✅ ilk kapsam uygulandı (manuel, denetimli).**

- Kapasite panelindeki her yetkinlik satırından `Düzenle` (yalnızca `personnel.update` izniyle) bir diyalog açılır.
- Diyalog gerçek mevcut durumu önceden işaretler; kullanıcı kişileri açıkça işaretler. **Hiçbir kişi otomatik atanmaz**; yalnızca durumu gerçekten değişen kişiler için PUT üretilir (`competency-diff.ts`, 7 test).
- Yazma, mevcut ve denetlenen `PUT /personnel/:id` üzerinden yapılır; yalnızca `skills`, `deviceSkills`, `version` gönderilir (iyimser kilit). Birim/rol gibi başka alanlar bu akıştan değişmez.
- Kayıt sonrası kapasite raporu yenilenir; sahte/otomatik yetkinlik yok ilkesi korunur.

**Bilinen sınır (ayrı iş):** Coverage motoru `Personnel.skills`/`deviceSkills` (string dizileri) okur; `/app/skills` matrisi ise ayrı `PersonnelSkill` tablosunu yönetir. Bu iki model henüz birleştirilmedi. Faz 4 düzenleyicisi **coverage'ın gerçekten okuduğu** alanları yazar; matris ile çift model tutarsızlığı ayrı ve riskli bir birleştirme işi olarak bırakılmıştır.

### Faz 5 — UX / akış
- Süpervizör için az adım; net hata/sonuç; kaydedilmemiş değişiklik göstergesi; güvenli taslak/otomatik kaydetme değerlendirmesi; masaüstü öncelikli, mobil korunur.

### Faz 6 — Test & güvenlik sertleştirme
- Unit/integration: eksik kapasite, coverage kapısı taslak-vs-finalize, yetkinsiz atama engeli, sahte satır yokluğu.
- Mevcut algoritma/API sözleşmeleri korunur; backend-frontend tutarlılığı; CI/CD bozulmaz.

---

## 4. Değişecek Dosyalar (özet)

**Backend**
- `backend/src/modules/schedules/schedule-auto-generator.service.ts` — kısmi apply + coverage özeti + provenance
- `backend/src/modules/schedules/dto/generate-schedule.dto.ts` — `requireFullCoverage?`
- `backend/src/modules/schedules/services/schedule-coverage.service.ts` — kapasite kırılımı
- `backend/src/modules/schedules/domain/coverage/*` — katman/yetkinlik çıktısı (dikkatli, testli)
- `backend/src/modules/schedules/schedule-validation.service.ts` — coverage raporlama ayrımı (publish gate aynı)
- `backend/src/modules/schedules/*/__tests__/*` — senaryo testleri

**Frontend**
- `frontend/src/app/features/scheduling/**` — DDD workspace/grid/store (önerilen konsolidasyon)
- `frontend/src/app/features/plans/plan-page.component.ts` — (alternatif) zengin grid
- `frontend/src/app/components/schedule-grid/**` — drag-drop/quick-assign (taşınacak)
- `frontend/src/app/features/scheduling/services/schedule-api.service.ts` — yeni uçlar

**Veri modeli**
- `backend/prisma/schema.prisma` — **yalnızca gerekirse** (kök neden veri, şema değil). `Assignment.source`/`isConfirmed` mevcut; ek kolon gerekmez.

---

## 5. Karar Gerektiren Noktalar

1. **UI konsolidasyonu:** Hangi yüzey ana ürün olacak?
   - (A) DDD Workspace üzerine inşa et (workflow/versiyon temiz; drag-drop taşınacak) — **önerilen**.
   - (B) PlanPage'i koru (drag-drop hazır; workflow ayrımı zayıf).
2. **Kısmi taslak varsayılanı:** `apply` varsayılan olarak kısmi mi yazsın (önerilen), yoksa `requireFullCoverage` opt-in mi?
3. **Coverage eksiklerinin sunumu:** `validate` içinde (a) hard ihlal olarak mı kalsın (publish doğal bloklanır), yoksa (b) ayrı "kapasite/eksik kadro" bölümü olarak mı gösterilsin? Publish gate her iki durumda da bloklar.
4. **"Yetkinlik bilgisi olmayan personele otomatik yetkinlik atama"** ifadesi belirsiz: (a) bu tür personele **atanmaz** (sahte veri yok ilkesiyle uyumlu), yoksa (b) gerçek kaynaktan **otomatik atanır** mı? Varsayılan yorum: **(a)**.

---

## 6. Riskler ve Korumalar

- **Finalizasyon güvenliği:** Taslak kapısı gevşerken publish kapıları **aynen** kalır; regresyon testleriyle doğrulanır.
- **İki yüzey tutarsızlığı:** Konsolidasyon kararı verilmeden UI işine başlanmaz.
- **Coverage motoru değişikliği:** Saf domain + mevcut 5C.26/5C.28 testleri; değişiklik yalnızca çıktı zenginleştirme, semantik korunur.
- **Gerçek veri/CI:** Hiçbir gerçek personel verisi veya CI/CD yapılandırması değiştirilmez.

---

## 7. Onay

Faz 1–4 ayrı PR'lar halinde tamamlandı. Faz 5 (UX/akış sertleştirme) ve Faz 6 (test & güvenlik) için onay bekleniyor.

Değişmeyen ilkeler: coverage kapısı finalizasyonda (validate/publish) korunur; eksik kadro/yetkinlik **görünür boşluk** olarak raporlanır; hiçbir gerçek personel/kadro verisi otomatik değiştirilmez; sahte/otomatik yetkinlik atanmaz.
