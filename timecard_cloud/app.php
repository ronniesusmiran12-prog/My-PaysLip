<?php require_once __DIR__.'/common.php';$u=require_login();?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title><?=h(APP_NAME)?></title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="topbar">
    <a class="brand" href="app.php" aria-label="My Timecard home">
      <span class="brand-mark" aria-hidden="true">T</span>
      <span><b>My Timecard</b><small>Employee workspace</small></span>
    </a>
    <div class="topbar-user">
      <span class="connection-status" id="connectionStatus" role="status" aria-live="polite"><i></i><span id="connectionLabel">Checking connection</span></span>
      <button class="avatar" id="headerAvatar" type="button" data-open-tab="profile" aria-label="Open profile">
        <img id="headerPhoto" alt="" hidden>
        <span id="headerInitial"><?=h(strtoupper(substr($u['full_name'],0,1)))?></span>
      </button>
      <span class="user-name"><?=h($u['full_name'])?></span>
      <a class="logout" href="logout.php">Log out</a>
    </div>
  </header>

  <nav class="tabs" role="tablist" aria-label="Main navigation">
    <button class="tab active" id="tab-attendance" role="tab" aria-label="Time Card" aria-selected="true" aria-controls="attendance" tabindex="0" data-tab="attendance"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Zm3 8h3v3H8z"/></svg><span>Time Card</span></button>
    <button class="tab" id="tab-payroll" role="tab" aria-label="Payroll" aria-selected="false" aria-controls="payroll" tabindex="-1" data-tab="payroll"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v12H4zM4 10h16M7 14h4M15 14h2"/></svg><span>Payroll</span></button>
    <button class="tab" id="tab-payslip" role="tab" aria-label="Payslip" aria-selected="false" aria-controls="payslip" tabindex="-1" data-tab="payslip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l3 3v15H6zM15 3v4h4M9 11h6M9 15h6M9 18h3"/></svg><span>Payslip</span></button>
    <button class="tab" id="tab-profile" role="tab" aria-label="Profile" aria-selected="false" aria-controls="profile" tabindex="-1" data-tab="profile"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/></svg><span>Profile</span></button>
    <button class="tab" id="tab-settings" role="tab" aria-label="Settings" aria-selected="false" aria-controls="settings" tabindex="-1" data-tab="settings"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a8 8 0 0 0-1.7-1L14.5 3h-5l-.4 3.1a8 8 0 0 0-1.7 1l-2.4-1-2 3.4L5 11a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a8 8 0 0 0 1.7 1l.4 3.1h5l.4-3.1a8 8 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5c.1-.3.1-.7.1-1Z"/></svg><span>Settings</span></button>
  </nav>

  <main>
    <section id="attendance" class="page active" role="tabpanel" aria-labelledby="tab-attendance" tabindex="0">
      <div class="offline-notice" id="offlineNotice" role="status" hidden><span id="offlineNoticeText">Offline mode: attendance changes are saved on this device and will sync when you reconnect. Use a private device and avoid changing the same date elsewhere before it syncs.</span> <button class="secondary" type="button" id="retryOfflineSync" hidden>Retry sync</button></div>
      <div class="page-heading">
        <div>
          <p class="eyebrow">EMPLOYEE PORTAL</p>
          <h1>Welcome back, <?=h($u['full_name'])?></h1>
          <p class="subheading">Track your shift and keep your attendance up to date.</p>
        </div>
        <div class="live-clock">
          <span id="liveDate">Today</span>
          <strong id="liveClock">--:--:--</strong>
          <small>Philippine time</small>
        </div>
      </div>

      <div class="quick-actions" aria-label="Quick actions">
        <button class="quick-action primary" type="button" data-open-tab="payroll"><span aria-hidden="true">₱</span> Review payroll</button>
        <button class="quick-action secondary" type="button" data-open-manual><span aria-hidden="true">＋</span> Add past timecard</button>
      </div>

      <div class="dashboard-summary" aria-label="Summary for selected month">
        <div class="summary-card"><span>Days logged</span><strong id="summaryDays">0</strong><small id="summaryPeriod">selected month</small></div>
        <div class="summary-card"><span>Paid hours</span><strong id="summaryHours">0.00</strong><small>recorded timecards</small></div>
        <div class="summary-card"><span>Overtime</span><strong id="summaryOvertime">0.00</strong><small>hours entered</small></div>
        <div class="summary-card summary-earnings"><span>Estimated earnings</span><strong id="summaryPay">₱0.00</strong><small>before payroll deductions</small></div>
      </div>

      <div class="timecard-layout">
        <div class="card punch-card">
          <div class="card-heading">
            <div>
              <p class="eyebrow">TODAY'S TIMECARD</p>
              <h2>Attendance</h2>
            </div>
            <span class="status-pill" id="shiftStatus">Not clocked in</span>
          </div>
          <p class="muted">Record each timecard event as it happens during your shift.</p>
          <div class="punch-timeline">
            <div><small>Time in</small><strong id="todayIn">--:--</strong></div>
            <div><small>Lunch out</small><strong id="todayLunchOut">--:--</strong></div>
            <div><small>Lunch in</small><strong id="todayLunchIn">--:--</strong></div>
            <div><small>Coffee out</small><strong id="todayCoffeeOut">--:--</strong></div>
            <div><small>Coffee in</small><strong id="todayCoffeeIn">--:--</strong></div>
            <div><small>Time out</small><strong id="todayOut">--:--</strong></div>
          </div>
          <div class="punch-actions">
            <button class="primary punch-button" id="punchIn">Time in</button>
            <button class="secondary punch-button" id="lunchOut" disabled>Lunch break out</button>
            <button class="secondary punch-button" id="lunchIn" disabled>Lunch break in</button>
            <button class="secondary punch-button" id="coffeeOut" disabled>Coffee break out</button>
            <button class="secondary punch-button" id="coffeeIn" disabled>Coffee break in</button>
            <button class="primary punch-button" id="punchOut" disabled>Time out</button>
          </div>
          <p class="punch-note" id="punchNote">Your timecard will be saved to your account. Break times are recorded separately; paid hours still use your unpaid-break setting.</p>
        </div>

        <div class="card shift-card">
          <p class="eyebrow">YOUR SHIFT</p>
          <h2>Work schedule</h2>
          <div class="shift-detail"><span>Scheduled hours</span><strong id="shiftSchedule"><?=h(format_time_12h($u['duty_start']))?> – <?=h(format_time_12h($u['duty_end']))?></strong></div>
          <div class="shift-detail"><span>Paid hours / day</span><strong><?=h($u['paid_hours'])?> hrs</strong></div>
          <div class="shift-detail"><span>Unpaid break</span><strong><?=h($u['break_hours'])?> hr</strong></div>
          <a class="text-link" href="#" data-open-tab="settings">Manage work settings <span aria-hidden="true">→</span></a>
        </div>
      </div>

      <div class="card attendance-history">
        <div class="card-heading section-heading">
          <div><p class="eyebrow">ATTENDANCE HISTORY</p><h2>Recent timecards</h2></div>
          <div class="month-filter"><label for="month">Month</label><input type="month" id="month"></div>
        </div>
        <div class="table-summary"><span><strong id="count">0</strong> records this month</span></div>
        <div class="scroll">
          <table>
            <thead><tr><th>Date</th><th>Time in</th><th>Lunch break</th><th>Coffee break</th><th>Time out</th><th>Paid hrs</th><th>OT hrs</th><th>Day type</th><th>Late in / lunch return</th><th>Pay after deductions</th><th></th></tr></thead>
            <tbody id="rows"></tbody>
          </table>
        </div>
      </div>

      <details class="card manual-entry">
        <summary>Manual attendance entry or correction</summary>
        <p class="hint">Use this for previous dates or to correct a timecard. Choose a date to load its saved times, including lunch and coffee breaks.</p>
        <div class="grid">
          <div><label for="date">Work date</label><input type="date" id="date"></div>
          <div><label for="kind">Holiday / day type</label><select id="kind"><option value="auto">Auto-detect</option><option value="regular">Regular day</option><option value="rest">Rest day</option><option value="regularHoliday">Regular holiday</option><option value="specialHoliday">Special holiday</option><option value="regularHolidayRest">Regular holiday + rest day</option><option value="specialHolidayRest">Special holiday + rest day</option></select></div>
          <div><label for="tin">Time in</label><input type="time" id="tin"></div>
          <div><label for="manualLunchOut">Lunch break out</label><input type="time" id="manualLunchOut"></div>
          <div><label for="manualLunchIn">Lunch break in</label><input type="time" id="manualLunchIn"></div>
          <div><label for="manualCoffeeOut">Coffee break out</label><input type="time" id="manualCoffeeOut"></div>
          <div><label for="manualCoffeeIn">Coffee break in</label><input type="time" id="manualCoffeeIn"></div>
          <div><label for="tout">Time out</label><input type="time" id="tout"></div>
          <div><label for="overtime">Overtime hours (30% premium)</label><input type="number" id="overtime" value="0" step=".25" min="0" max="24"></div>
          <div><label for="brk">Unpaid break (hours)</label><input type="number" id="brk" value="<?=h($u['break_hours'])?>" step=".25"></div>
          <div><label for="notes">Notes</label><input id="notes" maxlength="255"></div>
        </div>
        <p class="hint">Paid hours are capped at <?=h($u['paid_hours'])?>. Overtime hours are paid separately at 130% of the applicable hourly/day rate, plus the day-type multiplier.</p>
        <button class="primary" id="saveAtt">Save attendance</button>
      </details>
    </section>

    <section id="payroll" class="page" role="tabpanel" aria-labelledby="tab-payroll" tabindex="0" aria-hidden="true">
      <div class="page-heading compact-heading"><div><p class="eyebrow">PAY & EARNINGS</p><h1>Payroll</h1><p class="subheading">Estimate your pay for a selected period.</p></div></div>
      <div class="card">
        <h2>Payroll calculation</h2>
        <div class="grid"><div><label for="from">From</label><input type="date" id="from"></div><div><label for="to">To</label><input type="date" id="to"></div></div>
        <button class="primary action-button" id="calc">Refresh payroll / View payslip</button>
        <p class="hint">Payroll automatically recalculates when the date range, deductions, attendance, or settings change. Hourly rate = daily rate ÷ paid hours per day; regular earnings use paid hours × hourly rate × day multiplier, while overtime is shown separately. Late Time In and lunch returns beyond your configured unpaid-break duration are deducted per minute using the applicable hourly/day rate. Holiday multipliers: regular holiday 200%, special non-working holiday 130%; on a rest day: 260% and 150%. Overtime is paid at 130% of the applicable hourly/day rate. Confirm eligibility and rates with your employer.</p>
      </div>
      <div class="stats">
        <div><small>Gross earnings</small><b id="gross">₱0.00</b></div>
        <div><small>Late deduction</small><b id="lateDeductTotal">₱0.00</b></div>
        <div><small>Other deductions</small><b id="deductTotal">₱0.00</b></div>
        <div class="net-stat"><small>Net pay</small><b id="net">₱0.00</b></div>
        <div><small>Paid hours</small><b id="hours">0</b></div>
      </div>
      <div class="card">
        <h2>Deductions</h2>
        <div class="grid">
          <div><label for="sss">SSS</label><input id="sss" type="number" value="500"></div>
          <div><label for="philhealth">PhilHealth</label><input id="philhealth" type="number" value="125"></div>
          <div><label for="pagibig">Pag-IBIG</label><input id="pagibig" type="number" value="100"></div>
          <div><label for="hic">HIC</label><input id="hic" type="number" value="50.90"></div>
          <div><label for="tax">Tax</label><input id="tax" type="number" value="0"></div>
          <div><label for="other">Other</label><input id="other" type="number" value="0"></div>
        </div>
        <button id="saveDed" class="secondary action-button">Save deductions</button>
        <div id="breakdown"></div>
      </div>
    </section>

    <section id="payslip" class="page" role="tabpanel" aria-labelledby="tab-payslip" tabindex="0" aria-hidden="true">
      <div class="card no-print">
        <p class="eyebrow">PAY & EARNINGS</p><h2>Your payslip</h2>
        <p class="hint">Calculate a payroll period first, then print or save as PDF.</p>
        <button class="primary" id="printPayslip" type="button" onclick="window.print()">Print / Save PDF</button>
      </div>
      <div class="slip">
        <div class="payslip-accent" aria-hidden="true"></div>
        <div class="payslip-header">
          <div class="payslip-brand">
            <span class="payslip-brand-mark">T</span>
            <div><b>My Timecard</b><small><?=h(APP_NAME)?></small></div>
          </div>
          <div class="payslip-title"><span>PAYSLIP</span><b id="ppayrollStatus">Payroll statement</b></div>
        </div>
        <div class="payslip-employee-grid">
          <div class="payslip-info"><span>Employee</span><b id="pname"><?=h($u['full_name'])?></b></div>
          <div class="payslip-info"><span>Payroll period</span><b id="pperiod">—</b></div>
          <div class="payslip-info"><span>Duty schedule</span><b id="slipSchedule"><?=h(format_time_12h($u['duty_start']))?> – <?=h(format_time_12h($u['duty_end']))?></b></div>
          <div class="payslip-info"><span>Daily rate</span><b>₱<?=number_format((float)$u['daily_rate'],2).' / day'?></b></div>
        </div>
        <div class="payslip-summary">
          <div><span>Gross earnings</span><b id="pquickGross">₱0.00</b></div>
          <div><span>Total deductions</span><b id="pquickDeduct">₱0.00</b></div>
          <div class="payslip-net-summary"><span>Net pay</span><b id="pquickNet">₱0.00</b></div>
        </div>
        <div class="payslip-meta-strip">
          <span><i></i><b id="ppayrollStatusBadge">Payroll ready</b></span>
          <span>Generated <b id="pissued">—</b></span>
        </div>
        <div class="payslip-columns">
          <div class="payslip-column">
            <h3>EARNINGS</h3><div id="pearn"></div>
            <div class="sliprow total"><b>Gross earnings</b><b id="pgross">₱0.00</b></div>
            <h3>WORK DATE BREAKDOWN</h3><div id="pdays"></div>
            <p class="hint" id="specialHolidayNote"></p>
          </div>
          <div class="payslip-column">
            <h3>DEDUCTIONS</h3><div id="pdeduct"></div>
            <div class="sliprow total"><b>Total deductions</b><b id="ptotal">₱0.00</b></div>
            <div class="sliprow total netrow"><b>NET PAY</b><b id="pnet">₱0.00</b></div>
          </div>
        </div>
        <div class="payslip-footer">
          <div><span>Electronic payslip</span><b>My Timecard &amp; Payslip</b></div>
          <div class="payslip-seal"><span>✓</span><b>Verified<br><small>Timecard account</small></b></div>
        </div>
      </div>
    </section>

    <section id="profile" class="page" role="tabpanel" aria-labelledby="tab-profile" tabindex="0" aria-hidden="true">
      <div class="page-heading compact-heading"><div><p class="eyebrow">YOUR ACCOUNT</p><h1>My profile</h1><p class="subheading">Your personal and work information.</p></div></div>
      <div class="card profile-card">
        <div class="profile-photo-panel">
          <div class="profile-photo-frame">
            <img id="profilePhoto" alt="Profile photo" hidden>
            <span id="profileInitial"><?=h(strtoupper(substr($u['full_name'],0,1)))?></span>
          </div>
          <label class="secondary profile-upload-label" for="profilePhotoInput">Choose profile picture</label>
          <input class="visually-hidden" type="file" id="profilePhotoInput" accept="image/jpeg,image/png,image/webp">
          <p class="hint">JPG, PNG, or WebP; maximum 2 MB.</p>
        </div>
        <div class="profile-information">
          <h2 id="profileDisplayName"><?=h($u['full_name'])?></h2>
          <p id="profileEmail" class="muted"><?=h($u['email'])?></p>
          <div class="profile-info-grid">
            <div><small>Daily rate</small><strong id="profileRate">—</strong></div>
            <div><small>Work schedule</small><strong id="profileSchedule">—</strong></div>
            <div><small>Paid hours per day</small><strong id="profilePaidHours">—</strong></div>
            <div><small>Rest day</small><strong id="profileRestDay">—</strong></div>
            <div><small>Unpaid break</small><strong id="profileBreak">—</strong></div>
          </div>
          <a class="text-link" href="#" data-open-tab="settings">Edit work settings <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </section>

    <section id="settings" class="page" role="tabpanel" aria-labelledby="tab-settings" tabindex="0" aria-hidden="true">
      <div class="page-heading compact-heading"><div><p class="eyebrow">YOUR ACCOUNT</p><h1>Employee settings</h1><p class="subheading">Manage your profile and work schedule.</p></div></div>
      <div class="card">
        <h2>Work profile</h2>
        <div class="grid">
          <div><label for="name">Name</label><input id="name" value="<?=h($u['full_name'])?>"></div>
          <div><label for="rate">Daily rate (₱)</label><input id="rate" type="number" value="<?=h($u['daily_rate'])?>"></div>
          <div><label for="paid">Paid hours per day</label><input id="paid" type="number" value="<?=h($u['paid_hours'])?>"></div>
          <div><label for="defaultBreak">Unpaid break</label><input id="defaultBreak" type="number" value="<?=h($u['break_hours'])?>"></div>
          <div><label for="start">Duty start</label><input id="start" type="time" value="<?=h(substr($u['duty_start'],0,5))?>"></div>
          <div><label for="end">Duty end</label><input id="end" type="time" value="<?=h(substr($u['duty_end'],0,5))?>"></div>
          <div><label for="rest">Rest day</label><select id="rest"><option>Monday</option><option>Tuesday</option><option>Wednesday</option><option>Thursday</option><option>Friday</option><option>Saturday</option><option>Sunday</option></select></div>
        </div>
        <button class="primary action-button" id="saveSettings">Save settings</button>
      </div>
      <div class="card">
        <h2>Holiday calendar</h2>
        <p class="hint">Recurring Philippine holidays are calculated for any year. Add year-specific dates such as Eid or additional non-working days after their official proclamation; local holidays are not preloaded.</p>
        <div class="holiday-calendar">
          <div class="calendar-heading">
            <button type="button" class="secondary calendar-nav" id="calendarPrev" aria-label="Previous month">←</button>
            <strong id="calendarTitle"></strong>
            <button type="button" class="secondary calendar-nav" id="calendarNext" aria-label="Next month">→</button>
          </div>
          <div class="calendar-weekdays" aria-hidden="true"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
          <div class="calendar-grid" id="holidayCalendar"></div>
        </div>
        <div class="grid">
          <div><label for="hdate">Date</label><input type="date" id="hdate"></div>
          <div><label for="hname">Holiday name</label><input id="hname"></div>
          <div><label for="htype">Type</label><select id="htype"><option value="regularHoliday">Regular holiday</option><option value="specialHoliday">Special non-working holiday</option></select></div>
        </div>
        <button id="addHoliday" class="secondary action-button">Add holiday</button>
        <div id="holidayRows"></div>
      </div>
    </section>
  </main>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <script>window.APP={csrf:<?=json_encode(csrf_token())?>,user:<?=json_encode($u)?>};</script>
  <script src="app.js"></script>
</body>
</html>
