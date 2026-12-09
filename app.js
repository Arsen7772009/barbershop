// ====================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ====================================================
function pad(n) {
  return String(n).padStart(2, '0');
}

// Дата в формате 2026-12-08 (по местному времени)
function toDateStr(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

// '11:30' -> 690 (минуты от начала дня)
function timeToMin(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// 690 -> '11:30'
function minToTime(min) {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

// ====================================================
// НАСТРОЙКИ
// ====================================================
const DAYS_AHEAD = 7;     // на сколько дней вперёд можно записаться
const SLOT_STEP = 30;     // шаг сетки времени, минуты
const BUFFER_MIN = 60;    // нельзя записаться ближе чем через столько минут

// ====================================================
// ДАННЫЕ (тестовые, потом заменим на базу данных)
// ====================================================
const SERVICES = {
  male: [
    { id: 'm_cut', name: 'Только стрижка' },
    { id: 'm_cut_beard', name: 'Стрижка с бородой' }
  ],
  female: [
    { id: 'f_cut', name: 'Только стрижка' },
    { id: 'f_cut_color', name: 'Стрижка + покраска' }
  ]
};

const LENGTHS = {
  male: ['Короткая', 'Длинная'],
  female: ['Короткая', 'Каре', 'Длинная']
};

// Длительность (минуты) и цена для каждой комбинации "услуга|длина"
const PRICES = {
  'm_cut|Короткая':        { duration: 30,  price: 300 },
  'm_cut|Длинная':         { duration: 45,  price: 400 },
  'm_cut_beard|Короткая':  { duration: 60,  price: 500 },
  'm_cut_beard|Длинная':   { duration: 75,  price: 600 },
  'f_cut|Короткая':        { duration: 45,  price: 400 },
  'f_cut|Каре':            { duration: 60,  price: 500 },
  'f_cut|Длинная':         { duration: 75,  price: 600 },
  'f_cut_color|Короткая':  { duration: 150, price: 1500 },
  'f_cut_color|Каре':      { duration: 180, price: 1800 },
  'f_cut_color|Длинная':   { duration: 210, price: 2200 }
};

// workDays: 0 = воскресенье, 1 = понедельник ... 6 = суббота
const MASTERS = [
  {
    id: 1, name: 'Антон', age: 28, photo: 'images/masters/anton.jpg',
    genders: ['male'], services: ['m_cut', 'm_cut_beard'],
    workDays: [1, 2, 3, 4, 5, 6], start: '10:00', end: '19:00'
  },
  {
    id: 2, name: 'Дмитрий', age: 32, photo: 'images/masters/dmitry.jpg',
    genders: ['male'], services: ['m_cut', 'm_cut_beard'],
    workDays: [2, 3, 4, 5, 6], start: '10:00', end: '19:00'
  },
  {
    id: 3, name: 'Мария', age: 26, photo: 'images/masters/maria.jpg',
    genders: ['female'], services: ['f_cut', 'f_cut_color'],
    workDays: [1, 2, 3, 4, 5, 6], start: '10:00', end: '19:00'
  },
  {
    id: 4, name: 'Анна', age: 30, photo: 'images/masters/anna.jpg',
    genders: ['female'], services: ['f_cut'],
    workDays: [1, 2, 3, 4, 5], start: '10:00', end: '19:00'
  }
];

// Тестовые записи, чтобы было видно занятое время
const NOW = new Date();
const BOOKINGS = [
  { masterId: 1, date: toDateStr(NOW),             start: '13:00', duration: 60 },
  { masterId: 1, date: toDateStr(addDays(NOW, 1)), start: '11:00', duration: 45 },
  { masterId: 3, date: toDateStr(NOW),             start: '15:00', duration: 180 }
];

// ====================================================
// СОСТОЯНИЕ (что выбрал клиент)
// ====================================================
const state = {
  gender: null,
  serviceId: null,
  length: null,
  master: null,
  date: null,
  dateLabel: null,
  time: null
};

let currentStep = 1;

// ====================================================
// ЛОГИКА РАСПИСАНИЯ
// ====================================================
function getServiceDetails() {
  return PRICES[`${state.serviceId}|${state.length}`];
}

function getServiceName() {
  return SERVICES[state.gender].find(s => s.id === state.serviceId).name;
}

// Возвращает список слотов мастера на день: [{ time: '11:00', free: true/false }]
function getSlots(master, dateStr, duration) {
  const dayOfWeek = new Date(dateStr + 'T00:00:00').getDay();
  if (!master.workDays.includes(dayOfWeek)) return [];

  const workStart = timeToMin(master.start);
  const workEnd = timeToMin(master.end);

  const now = new Date();
  const isToday = dateStr === toDateStr(now);
  const minStart = isToday ? now.getHours() * 60 + now.getMinutes() + BUFFER_MIN : 0;

  const dayBookings = BOOKINGS.filter(b => b.masterId === master.id && b.date === dateStr);

  const slots = [];
  for (let s = workStart; s + duration <= workEnd; s += SLOT_STEP) {
    // Пересекается ли услуга с уже существующей записью
    const busy = dayBookings.some(b => {
      const bStart = timeToMin(b.start);
      return s < bStart + b.duration && bStart < s + duration;
    });
    const past = s < minStart;
    slots.push({ time: minToTime(s), free: !busy && !past });
  }
  return slots;
}

// ====================================================
// ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ
// ====================================================
const backBtn = document.getElementById('backBtn');
const progress = document.getElementById('progress');

function showStep(step) {
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  const id = step === 'done' ? 'stepDone' : 'step' + step;
  document.getElementById(id).classList.add('active');

  currentStep = step;
  backBtn.hidden = (step === 1 || step === 'done');
  progress.textContent = step === 'done' ? '' : `Шаг ${step} из 6`;
  window.scrollTo(0, 0);
}

backBtn.addEventListener('click', () => {
  if (typeof currentStep === 'number' && currentStep > 1) {
    showStep(currentStep - 1);
  }
});

// ====================================================
// ШАГ 1: пол
// ====================================================
document.querySelectorAll('[data-gender]').forEach(btn => {
  btn.addEventListener('click', () => {
    state.gender = btn.dataset.gender;
    state.serviceId = null;
    state.length = null;
    renderStep2();
    showStep(2);
  });
});

// ====================================================
// ШАГ 2: услуга и длина
// ====================================================
function markSelected(box, selectedBtn) {
  box.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
  selectedBtn.classList.add('selected');
}

function updateStep2Info() {
  const info = document.getElementById('serviceInfo');
  const nextBtn = document.getElementById('step2Next');
  const ready = state.serviceId && state.length;

  nextBtn.disabled = !ready;
  if (!ready) {
    info.textContent = '';
    return;
  }
  const { duration, price } = getServiceDetails();
  info.textContent = `Примерно ${duration} мин, ${price} грн`;
}

function renderStep2() {
  const serviceBox = document.getElementById('serviceOptions');
  const lengthBox = document.getElementById('lengthOptions');
  serviceBox.innerHTML = '';
  lengthBox.innerHTML = '';

  SERVICES[state.gender].forEach(service => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = service.name;
    btn.addEventListener('click', () => {
      state.serviceId = service.id;
      markSelected(serviceBox, btn);
      updateStep2Info();
    });
    serviceBox.appendChild(btn);
  });

  LENGTHS[state.gender].forEach(length => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = length;
    btn.addEventListener('click', () => {
      state.length = length;
      markSelected(lengthBox, btn);
      updateStep2Info();
    });
    lengthBox.appendChild(btn);
  });

  updateStep2Info();
}

document.getElementById('step2Next').addEventListener('click', () => {
  renderStep3();
  showStep(3);
});

// ====================================================
// ШАГ 3: мастер
// ====================================================
function renderStep3() {
  const list = document.getElementById('mastersList');
  list.innerHTML = '';

  const available = MASTERS.filter(m =>
    m.genders.includes(state.gender) && m.services.includes(state.serviceId)
  );

  if (available.length === 0) {
    list.innerHTML = '<p class="info">Для этой услуги пока нет мастеров.</p>';
    return;
  }

  available.forEach(master => {
    const card = document.createElement('div');
    card.className = 'master-card';

    const photo = document.createElement('div');
    photo.className = 'master-photo';
    photo.style.backgroundImage = `url('${master.photo}')`;

    const name = document.createElement('div');
    name.className = 'master-name';
    name.textContent = `${master.name}, ${master.age}`;

    card.appendChild(photo);
    card.appendChild(name);

    card.addEventListener('click', () => {
      state.master = master;
      renderStep4();
      showStep(4);
    });

    list.appendChild(card);
  });
}

// ====================================================
// ШАГ 4: день
// ====================================================
function renderStep4() {
  const box = document.getElementById('daysList');
  box.innerHTML = '';
  const { duration } = getServiceDetails();

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(new Date(), i);
    const dateStr = toDateStr(date);
    const hasFree = getSlots(state.master, dateStr, duration).some(s => s.free);

    let label;
    if (i === 0) label = 'Сегодня';
    else if (i === 1) label = 'Завтра';
    else label = date.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });

    const btn = document.createElement('button');
    btn.className = 'day-btn';
    btn.textContent = label;
    btn.disabled = !hasFree;

    btn.addEventListener('click', () => {
      state.date = dateStr;
      state.dateLabel = date.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
      renderStep5();
      showStep(5);
    });

    box.appendChild(btn);
  }
}

// ====================================================
// ШАГ 5: время
// ====================================================
function renderStep5() {
  const grid = document.getElementById('timeGrid');
  grid.innerHTML = '';
  const { duration } = getServiceDetails();

  getSlots(state.master, state.date, duration).forEach(slot => {
    const btn = document.createElement('button');
    btn.className = 'time-btn';
    btn.textContent = slot.time;
    btn.disabled = !slot.free;

    btn.addEventListener('click', () => {
      state.time = slot.time;
      renderStep6();
      showStep(6);
    });

    grid.appendChild(btn);
  });
}

// ====================================================
// ШАГ 6: контакты и подтверждение
// ====================================================
function renderStep6() {
  const summary = document.getElementById('summary');
  summary.innerHTML = '';
  const { price } = getServiceDetails();

  const lines = [
    `Услуга: ${getServiceName()}, ${state.length}`,
    `Мастер: ${state.master.name}`,
    `Дата: ${state.dateLabel}`,
    `Время: ${state.time}`,
    `Стоимость: ${price} грн`
  ];

  lines.forEach(text => {
    const row = document.createElement('div');
    row.textContent = text;
    summary.appendChild(row);
  });
}

document.getElementById('submitBtn').addEventListener('click', () => {
  const name = document.getElementById('clientName').value.trim();
  const phone = document.getElementById('clientPhone').value.trim();
  const comment = document.getElementById('clientComment').value.trim();

  if (name.length < 2) {
    alert('Введите ваше имя');
    return;
  }
  if (phone.replace(/\D/g, '').length < 10) {
    alert('Введите корректный номер телефона');
    return;
  }

  // Проверяем, что время ещё свободно (на случай, если его только что заняли)
  const { duration } = getServiceDetails();
  const stillFree = getSlots(state.master, state.date, duration)
    .some(s => s.time === state.time && s.free);

  if (!stillFree) {
    alert('Это время уже занято. Выберите другое.');
    renderStep5();
    showStep(5);
    return;
  }

  BOOKINGS.push({
    masterId: state.master.id,
    date: state.date,
    start: state.time,
    duration,
    name,
    phone,
    comment
  });

  document.getElementById('doneText').textContent =
    `Вы записаны к мастеру ${state.master.name} на ${state.dateLabel}, ${state.time}.`;
  showStep('done');
});

// ====================================================
// СТАРТ
// ====================================================
showStep(1);