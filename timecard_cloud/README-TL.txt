MY TIMECARD & PAYSLIP — PHP + MYSQL LOGIN VERSION

KAILANGAN:
- PHP 7.4+ (recommended PHP 8.x)
- MySQL/MariaDB
- PHP PDO MySQL extension
- HTTPS strongly recommended

INSTALLATION:
1. Gumawa ng MySQL database sa hosting control panel.
2. Buksan ang phpMyAdmin, piliin ang database, at i-Import ang schema.sql.
3. I-upload ang lahat ng files/folders sa public_html o htdocs.
4. Kopyahin ang config.example.php bilang config.php.
5. I-edit ang config.php at ilagay ang database host, database name, username at password.
6. Buksan ang domain mo sa browser at mag-register ng account.
7. Mag-login gamit ang email at password. Ang attendance, holiday dates, deductions at settings ay naka-save sa database at puwedeng buksan sa ibang device.

OFFLINE ATTENDANCE:
- Kailangan munang buksan ang timecard habang online para maihanda ang offline app at lokal na attendance snapshot.
- Pagkatapos, sa parehong browser at device, puwedeng mag-time in/out o mag-save ng manual attendance kapag walang internet. Naka-queue ito sa browser at isi-sync kapag bumalik ang koneksyon at nabuksan ang app.
- Huwag baguhin ang parehong work date sa ibang device bago mag-sync; ang pending offline entry ang magiging naka-save para sa petsang iyon.
- Payroll, payslip, profile at settings ay nangangailangan pa rin ng internet. Hindi rin puwedeng mag-login offline.
- Panatilihing pribado ang device at huwag burahin ang browser data habang may attendance na hindi pa naka-sync. Ang app page, attendance snapshot at pending records ay nakaimbak nang lokal sa browser; ang logout ay nagtatanggal ng cached private page.

DATABASE UPDATE PARA SA EXISTING INSTALLATION:
- Mag-backup muna. Patakbuhin lamang ang ALTER TABLE na kulang pa sa database; huwag ulitin kung naroon na ang column.
- Para sa profile picture:
  ALTER TABLE users
    ADD COLUMN profile_photo VARCHAR(255) NULL AFTER password_hash;
- Para sa overtime:
  ALTER TABLE attendance
    ADD COLUMN overtime_hours DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER break_hours;
- Para sa lunch at coffee break, kung wala pa ang mga column:
  ALTER TABLE attendance
    ADD COLUMN lunch_out TIME NULL AFTER time_out,
    ADD COLUMN lunch_in TIME NULL AFTER lunch_out,
    ADD COLUMN coffee_out TIME NULL AFTER lunch_in,
    ADD COLUMN coffee_in TIME NULL AFTER coffee_out;
- Para sa bagong installation, kasama na ang mga column na ito sa schema.sql.
- Profile pictures accept JPG, PNG, or WebP up to 2 MB; uploaded images are validated and saved under a random filename.

SECURITY:
- Huwag ipadala sa kahit kanino ang config.php o database password.
- Gumamit ng HTTPS.
- Gumamit ng unique password.
- Mag-backup ng database.
- Huwag i-upload ang config.example.php na may totoong credentials; config.php lang ang may private credentials.

PAYROLL NOTES:
- Default: ₱755/day, 2 PM–11 PM, 1-hour unpaid break, 8 paid hours, Thursday rest day.
- Overtime is excluded/capped at configured paid hours.
- Late Time In and lunch returns beyond the configured unpaid-break duration are deducted with no grace period. The per-minute deduction is daily rate ÷ paid hours, adjusted by the day-type multiplier, and capped at that day's gross pay.
- The timecard and manual attendance entry store Time In, Lunch Out/In, Coffee Out/In, and Time Out. Selecting a date in manual entry loads its saved attendance for editing. The configured unpaid-break setting remains the base break deduction; only lunch time beyond that duration adds a late-return deduction. Coffee break punches are recorded but are not deducted.
- Multipliers: regular day 1.0, rest day 1.3, regular holiday 2.0, special non-working 1.3, regular holiday on rest day 2.6, special non-working on rest day 1.5.
- Overtime pay is entered in manual attendance as overtime hours and paid separately. The formula is overtime hours × (daily rate ÷ paid hours) × applicable day multiplier × 1.30. This provides the 30% overtime premium on an ordinary workday and keeps holiday/rest-day multipliers visible.
- Payroll totals recalculate when the period, deductions, attendance, or settings change. Automatic day classification is stored as `auto` and resolved from the saved holiday calendar and configured rest day; existing regular/rest-day entries are also reclassified when their date is added to the holiday calendar.
- The calendar calculates recurring national holidays and Easter-based dates for any year; the 2026 nationwide proclamation list is also preloaded. It shows regular-holiday (200%), special non-working (130%), and special-working (100%) rates, adjusted for rest days. Eid and other year-specific proclamation dates, plus local holidays, must be added from official sources.
- December 8 is recognized as the recurring Philippine special non-working holiday for the Feast of the Immaculate Conception of Mary, regardless of an older saved day-type value.
- Payslips include a work-date breakdown with the holiday name, day type, applicable rate, and daily amount; special non-working holiday entries include a 130% pay explanation.
- This is a personal tracker, not an official payroll engine. Holiday eligibility, unworked holiday pay, consecutive holidays, night differential, and company-specific rules may need additional logic. Confirm payroll with HR.
- Add Eid, other year-specific proclamation dates, and local holidays only after checking the official Philippine holiday proclamation for that year.
