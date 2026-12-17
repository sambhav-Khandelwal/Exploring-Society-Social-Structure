const { worlds, lessons, questions, final } = window.SOCIETY_COURSE;
const lessonById = Object.fromEntries(lessons.map(lesson => [lesson.id, lesson]));
const main = document.querySelector('main');
const storageKey = 'society-quest-progress-v1';
const defaultState = () => ({
  lessonAnswers: {}, mistakes: {}, last: null, streak: 0, mastery: {},
  exam: {}, examIndex: 0, submitted: false, best: null, sound: false, rate: 1,
});
let state = defaultState();
try {
  state = { ...state, ...JSON.parse(localStorage.getItem(storageKey) || '{}') };
} catch {
  // The current session remains usable when browser storage is unavailable.
}
let route = [];
let quizIndex = 0;
let quizDraft = [];
let reviewId = null;
let reviewFeedback = null;
let audioContext;
let reading = 0;

const label = index => String.fromCharCode(65 + index);
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const rich = value => escape(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const link = lesson => `#/lesson/${lesson}`;
const equalAnswers = (selected, correct) => selected.length === correct.length &&
  correct.every(option => selected.includes(option));

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Progress can still be used in memory for this session.
  }
}

function answeredIn(lesson) {
  return lesson.quiz.filter(id => Object.hasOwn(state.lessonAnswers, id)).length;
}

function progress() {
  const attempted = Object.values(state.lessonAnswers);
  const completed = lessons.filter(lesson => answeredIn(lesson) === lesson.quiz.length).length;
  const accuracy = attempted.length ? Math.round(100 * attempted.filter(attempt => attempt.ok).length / attempted.length) : null;
  return { completed, accuracy, xp: Object.keys(state.mastery).length * 10 + completed * 20 };
}

function updateBar() {
  const { completed, xp } = progress();
  const percent = Math.round(100 * completed / lessons.length);
  document.querySelector('#player').textContent = `LV ${Math.floor(xp / 120) + 1} · ${xp} XP`;
  const bar = document.querySelector('#top-progress');
  bar.setAttribute('aria-valuenow', percent);
  bar.firstElementChild.style.width = `${percent}%`;
  const sound = document.querySelector('#sound');
  sound.setAttribute('aria-pressed', state.sound);
  sound.textContent = state.sound ? 'Sound on' : 'Sound off';
  document.querySelectorAll('header nav a').forEach(anchor => {
    if (anchor.hash === location.hash ||
        (!route[0] && anchor.hash === '#/')) {
      anchor.setAttribute('aria-current', 'page');
    } else {
      anchor.removeAttribute('aria-current');
    }
  });
}

const stat = (value, title) => `<div class="stat"><strong>${value}</strong><span>${title}</span></div>`;
const pageHead = (label, title, intro = '') => `<div class="page-head">
  <span class="kicker">${label}</span><h1>${title}</h1>${intro ? `<p class="muted">${intro}</p>` : ''}
</div>`;

function journey() {
  const { completed, accuracy } = progress();
  const last = lessonById[state.last];
  const unfinished = lesson => answeredIn(lesson) < lesson.quiz.length;
  const next = last && unfinished(last) ? last : lessons.find(unfinished) || last || lessons[0];
  const mistakeCount = Object.keys(state.mistakes).length;
  const worldCards = worlds.map(world => {
    const items = lessons.filter(lesson => lesson.module === world.module);
    const done = items.filter(lesson => answeredIn(lesson) === lesson.quiz.length).length;
    return `<section class="world">
      <div class="world-head">
        <div class="row spread"><span class="kicker">World ${world.module}</span><span>${done}/${items.length} done</span></div>
        <h3>${escape(world.title)}</h3><p>${escape(world.intro)}</p>
      </div>
      <ol>${items.map(lesson => {
        const count = answeredIn(lesson);
        const status = count === lesson.quiz.length ? 'Complete' : `${lesson.topics.length} lecture ${lesson.topics.length === 1 ? 'topic' : 'topics'}`;
        const marker = count === lesson.quiz.length ? '✓' : count ? '◐' : '○';
        return `<li><a href="${link(lesson.id)}"><span aria-hidden="true" class="check">${marker}</span><span>${escape(lesson.title)}</span><small>${status}</small></a></li>`;
      }).join('')}</ol>
    </section>`;
  }).join('');
  main.innerHTML = `<section class="hero">
    <div class="hero-copy">
      <span class="kicker">IIMB BBA DBE / Term 4</span>
      <h1>Society Quest</h1>
      <p class="subject">Exploring Society &amp; Social Structure</p>
      <p>Read the notes, test each idea with past-paper questions, and come back to the ones you missed.</p>
      <a class="btn primary" id="start" href="${link(next.id)}">${state.last ? 'Resume learning' : 'Start learning'}</a>
    </div>
    <div class="hero-progress">
      <div class="pixel-divider" aria-hidden="true"></div><h2>Your progress</h2>
      <div class="progress-grid">
        ${stat(`${completed}/${lessons.length}`, 'Lessons finished')}
        ${stat(accuracy === null ? '–' : `${accuracy}%`, 'First-answer accuracy')}
        ${stat(state.streak, 'Correct in a row')}
        ${stat(state.best === null ? '–' : `${state.best}/${final.length}`, 'Best boss score')}
      </div>
    </div>
  </section>
  <div class="section-title"><h2>The journey</h2><p class="muted">4 worlds · 53 transcript topics · 100 PYQs</p></div>
  <div class="world-grid">${worldCards}</div>
  <div class="section-title"><h2>Practice and revise</h2></div>
  <div class="utility-grid">
    <section class="card utility"><h3>Redo mistakes</h3><p>${mistakeCount ? `${mistakeCount} ${mistakeCount === 1 ? 'question' : 'questions'} to revisit.` : 'Questions you miss appear here.'}</p><a class="btn" href="#/redo">Open redo queue</a></section>
    <section class="card utility boss"><h3>Boss test</h3><p>32 set-aside PYQs, eight from each module. See results after you submit.</p><a class="btn secondary" href="#/boss">${state.submitted ? 'See last result' : 'Open boss test'}</a></section>
    <section class="card utility"><h3>Cheat sheet</h3><p>Review the main theories and flip the recall cards.</p><a class="btn" href="#/revision">Open cheat sheet</a></section>
    <section class="card utility"><h3>Coverage</h3><p>Find a concept or jump directly to any transcript topic.</p><a class="btn" href="#/coverage">Browse topics</a></section>
  </div>
  <div class="row spread section-title"><a class="tool-link muted" href="https://dbe-term-4.vercel.app/">Term 4 subject hub</a><button class="faint-button" type="button" data-action="reset">Reset my progress</button></div>`;
}

function topicBlock(topic) {
  const blocks = [];
  let items = [];
  const flush = () => {
    if (items.length) blocks.push(`<ol>${items.join('')}</ol>`);
    items = [];
  };
  for (const block of topic.blocks) {
    const numbered = block.match(/^\d+\. (.+)$/);
    if (numbered) items.push(`<li data-read>${rich(numbered[1])}</li>`);
    else {
      flush();
      blocks.push(`<p data-read>${rich(block)}</p>`);
    }
  }
  flush();
  return `<section class="card topic" id="clip-${topic.id}" tabindex="-1">
    <span class="clip">Lecture ${topic.id}</span><h2 data-read>${escape(topic.title)}</h2>${blocks.join('')}
  </section>`;
}

function flashcards(cards) {
  return cards.map(([prompt, answer]) => `<details class="flash"><summary>${escape(prompt)}</summary>
    <p>${rich(answer)}</p></details>`).join('');
}

function lessonView(lesson) {
  const index = lessons.indexOf(lesson);
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  const world = worlds[lesson.module - 1];
  const visual = lesson.visual ? `<section class="card visual"><h2>${escape(lesson.visual[0])}</h2><div class="visual-steps">
    ${lesson.visual[1].map(([title, detail]) => `<div><strong>${escape(title)}</strong>${escape(detail)}</div>`).join('')}
  </div></section>` : '';
  main.innerHTML = `<div class="page-head">
    <a class="breadcrumb" href="#/">Journey map</a>
    <span class="kicker">World ${world.module} · ${escape(world.title)}</span>
    <h1>${escape(lesson.title)}</h1><p class="muted">${escape(lesson.intro)}</p>
  </div>
  <div class="lesson-grid">
    <article class="notes" aria-label="Lesson notes">
      <div class="row audio"><button type="button" class="btn small" data-action="listen" ${'speechSynthesis' in window ? '' : 'disabled'}>Listen to notes</button>
        <label for="rate">Speed</label>
        <select id="rate">${[.8, 1, 1.2, 1.5].map(rate => `<option value="${rate}"${rate === state.rate ? ' selected' : ''}>${rate}×</option>`).join('')}</select>
        <a class="tool-link" id="quiz-link" href="#/lesson/${lesson.id}/quiz">Jump to quiz</a>
      </div>
      ${visual}
      ${lesson.topics.map(topicBlock).join('')}
      ${lesson.traps.map(([title, body]) => `<div class="trap" data-read><strong>${escape(title)}</strong>${rich(body)}</div>`).join('')}
      <section class="stack"><h2>Flashcards</h2>${flashcards(lesson.cards)}</section>
      <div class="row spread">
        <a class="btn" href="${previous ? link(previous.id) : '#/'}">${previous ? 'Previous lesson' : 'Journey map'}</a>
        <a class="btn primary" href="${next ? link(next.id) : '#/boss'}">${next ? 'Next lesson' : 'Boss test'}</a>
      </div>
    </article>
    <aside class="quiz-anchor" id="quiz-panel" aria-label="Lesson quiz" tabindex="-1"></aside>
  </div>`;
  drawLessonQuiz(lesson);
}

function questionMeta(question) {
  return question.date ? `PYQ Q${question.id} · ${question.date} · M${question.module}` : `Practice · M${question.module}`;
}

function questionView(question, selected, reveal) {
  return `<p class="q-meta">${questionMeta(question)}</p>
    <p class="q-stem">${escape(question.stem)}</p>
    ${question.correct.length > 1 ? '<p class="muted">Select all that apply.</p>' : ''}
    <div class="options">${question.options.map((option, i) => {
      const chosen = selected.includes(i);
      const cls = reveal && question.correct.includes(i) ? 'is-correct' : reveal && chosen ? 'is-wrong' : '';
      return `<button type="button" class="option ${cls}" data-action="option" data-index="${i}"
        aria-pressed="${chosen}" ${reveal ? 'disabled' : ''}><span class="letter">${label(i)}</span><span>${escape(option)}</span></button>`;
    }).join('')}</div>`;
}

function answerNames(question, selections) {
  return selections.length ? selections.map(i => `${label(i)}. ${escape(question.options[i])}`).join(' / ') : 'Unanswered';
}

function feedback(question, attempt) {
  return `<div class="feedback ${attempt.ok ? '' : 'wrong'}" role="status">
    <strong>${attempt.ok ? 'Correct' : 'Correct answer'}${attempt.ok ? '' : ` · ${answerNames(question, question.correct)}`}</strong>
    <p>${escape(question.explanation)}</p>
  </div>`;
}

function focusQuizControl(selector) {
  const next = main.querySelector(selector);
  if (next) next.focus({ preventScroll: true });
}

function drawLessonQuiz(lesson) {
  const panel = main.querySelector('#quiz-panel');
  const id = lesson.quiz[quizIndex];
  if (!id) {
    const correct = lesson.quiz.filter(id => state.lessonAnswers[id]?.ok).length;
    panel.innerHTML = `<section class="card quiz stack">
      <h2>Lesson quiz complete</h2><p>${correct} of ${lesson.quiz.length} correct on the first try.</p>
      <div class="row"><button type="button" class="btn" data-action="quiz-review">Review answers</button><a class="btn" href="#/redo">Redo mistakes</a></div>
    </section>`;
    return;
  }
  const question = questions[id];
  const attempt = state.lessonAnswers[id];
  panel.innerHTML = `<section class="card quiz stack">
    <div class="row spread"><h2>Lesson quiz</h2><small>${quizIndex + 1} / ${lesson.quiz.length}</small></div>
    ${questionView(question, attempt?.selected || quizDraft, Boolean(attempt))}
    ${attempt ? feedback(question, attempt) : ''}
    <div class="row spread">
      <button type="button" class="btn small" data-action="quiz-back" ${quizIndex === 0 ? 'disabled' : ''}>Previous</button>
      ${attempt ? `<button type="button" class="btn primary small" data-action="quiz-next">${quizIndex + 1 === lesson.quiz.length ? 'Finish quiz' : 'Next question'}</button>` :
        question.correct.length > 1 ? `<button type="button" class="btn primary small" data-action="quiz-check" ${quizDraft.length ? '' : 'disabled'}>Check answer</button>` : ''}
    </div>
  </section>`;
}

function tone(ok) {
  if (!state.sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audioContext ||= new Audio();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    const sound = audioContext.createOscillator();
    const volume = audioContext.createGain();
    sound.type = 'triangle';
    sound.frequency.value = ok ? 645 : 215;
    volume.gain.setValueAtTime(.065, audioContext.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .18);
    sound.connect(volume).connect(audioContext.destination);
    sound.start();
    sound.stop(audioContext.currentTime + .19);
  } catch {
    // Audio is optional for all study activities.
  }
}

function record(id, submitted, isRedo = false) {
  const ok = equalAnswers(submitted, questions[id].correct);
  const attempt = { selected: [...submitted], ok };
  if (!isRedo) state.lessonAnswers[id] = attempt;
  if (ok) {
    delete state.mistakes[id];
    state.mastery[id] = true;
  } else {
    state.mistakes[id] = true;
  }
  state.streak = ok ? state.streak + 1 : 0;
  quizDraft = [];
  save();
  updateBar();
  tone(ok);
  return attempt;
}

function redo() {
  const ids = Object.keys(state.mistakes);
  if (!reviewFeedback && !ids.includes(reviewId)) reviewId = ids[0];
  const question = questions[reviewId];
  main.innerHTML = pageHead('Review', 'Redo mistakes',
    'Correct a question to remove it from your redo queue.');
  if (!question) {
    main.insertAdjacentHTML('beforeend', '<div class="card stack"><h2>Your queue is clear</h2><p>Any missed lesson or boss-test question will appear here.</p><div><a class="btn" href="#/">Journey map</a></div></div>');
    return;
  }
  main.insertAdjacentHTML('beforeend', `<div class="exam-layout">
    <section class="card quiz stack">
      <h2>${ids.length} ${ids.length === 1 ? 'question' : 'questions'} left</h2>
      ${questionView(question, reviewFeedback?.selected || quizDraft, Boolean(reviewFeedback))}
      ${reviewFeedback ? `${feedback(question, reviewFeedback)}<div><button type="button" class="btn primary" data-action="redo-next">Next in queue</button></div>` :
        question.correct.length > 1 ? `<button type="button" class="btn" data-action="redo-check" ${quizDraft.length ? '' : 'disabled'}>Check answer</button>` : ''}
    </section>
    <aside class="card"><a class="tool-link" href="${link(question.lesson)}">Revisit the related lesson</a></aside>
  </div>`);
}

function examView() {
  main.innerHTML = pageHead('Final assessment', 'Boss test', '32 past-paper questions · eight per module');
  if (state.submitted) {
    examResults();
    return;
  }
  const question = questions[final[state.examIndex]];
  const selected = state.exam[question.id] || [];
  const total = final.filter(id => state.exam[id]?.length).length;
  main.insertAdjacentHTML('beforeend', `<div class="exam-layout">
    <section class="card quiz stack">
      <h2>Question ${state.examIndex + 1} of ${final.length}</h2>
      ${questionView(question, selected, false)}
      <div class="row spread">
        <button type="button" class="btn" data-action="exam-prev" ${state.examIndex === 0 ? 'disabled' : ''}>Previous</button>
        <button type="button" class="btn primary" data-action="exam-next" ${state.examIndex === final.length - 1 ? 'disabled' : ''}>Next question</button>
      </div>
    </section>
    <aside class="card">
      <strong>${total} of ${final.length} answered</strong>
      <p class="muted">Change answers freely before submitting.</p>
      <div class="pagination" aria-label="Jump to a test question">${final.map((id, i) => `<button type="button" class="q-jump ${state.exam[id]?.length ? 'answered' : ''}" ${state.examIndex === i ? 'aria-current="step"' : ''} data-action="exam-jump" data-index="${i}" aria-label="Question ${i + 1}${state.exam[id]?.length ? ', answered' : ''}">${i + 1}</button>`).join('')}</div>
      <button type="button" class="btn secondary" data-action="exam-submit" ${total ? '' : 'disabled'}>Submit test</button>
    </aside>
  </div>`);
}

function scoreExam() {
  return final.map(id => {
    const question = questions[id];
    const selected = state.exam[id] || [];
    return { question, selected, ok: equalAnswers(selected, question.correct) };
  });
}

function examResults() {
  const results = scoreExam();
  const score = results.filter(result => result.ok).length;
  const totals = worlds.map(world => {
    const relevant = results.filter(result => result.question.module === world.module);
    return stat(`${relevant.filter(result => result.ok).length}/${relevant.length}`, `Module ${world.module}`);
  }).join('');
  main.insertAdjacentHTML('beforeend', `<div class="stack">
    <section class="card stack">
      <h2>${score} / ${final.length} · ${Math.round(100 * score / final.length)}%</h2>
      <div class="progress-grid">${totals}</div>
      <div class="row"><a class="btn primary" href="#/redo">Redo mistakes</a><button type="button" class="btn" data-action="exam-retake">Retake test</button></div>
    </section>
    <div class="section-title"><h2>Review answers</h2><p class="muted">Missed questions first</p></div>
    <div class="stack result-list">${[...results].sort((a, b) => Number(a.ok) - Number(b.ok)).map(({ question, selected, ok }) => `
      <details class="${ok ? 'solved' : 'missed'}"><summary>${ok ? 'Correct' : 'Missed'} · Q${question.id} · ${escape(question.stem)}</summary>
        <p class="q-meta">${questionMeta(question)}</p>
        <p><strong>Your answer:</strong> ${answerNames(question, selected)}</p>
        <p><strong>Correct:</strong> ${answerNames(question, question.correct)}</p>
        <p>${escape(question.explanation)}</p><p><a href="${link(question.lesson)}">Revisit the related lesson</a></p>
      </details>`).join('')}</div>
  </div>`);
}

function revision() {
  main.innerHTML = pageHead('Revision', 'Cheat sheet', 'Open a card to check what you can recall, or jump straight to the full lesson.');
  for (const world of worlds) {
    const items = lessons.filter(lesson => lesson.module === world.module);
    main.insertAdjacentHTML('beforeend', `<section>
      <div class="section-title"><h2>Module ${world.module} · ${escape(world.title)}</h2></div>
      <div class="revision-grid">${items.map(lesson => `<article class="card stack">
        <h3><a class="tool-link" href="${link(lesson.id)}">${escape(lesson.title)}</a></h3>
        <p class="muted">${escape(lesson.intro)}</p>
        ${flashcards(lesson.cards)}
      </article>`).join('')}</div>
    </section>`);
  }
}

function coverage() {
  main.innerHTML = pageHead('Course index', 'Transcript coverage', 'All 53 lecture topics appear in the notes. Search a concept or open a module to find a clip.');
  main.insertAdjacentHTML('beforeend', `<div class="stack">
    <label class="search">Search notes and transcript topics <input id="coverage-search" type="search" placeholder="Try anomie or division of labour"></label>
    <div class="stack coverage-results" id="coverage-results"></div>
  </div>`);
  drawCoverage('');
}

function drawCoverage(query) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const groups = worlds.map(world => {
    const matches = lessons.filter(lesson => lesson.module === world.module).flatMap(lesson =>
      lesson.topics.filter(topic => {
        const corpus = [topic.id, topic.title, topic.sourceTitle, lesson.title, ...topic.blocks].join(' ').toLocaleLowerCase();
        return terms.every(term => corpus.includes(term));
      }).map(topic => ({ topic, lesson })));
    if (!matches.length) return '';
    return `<details ${terms.length ? 'open' : ''}><summary>Module ${world.module} · ${escape(world.title)} (${matches.length})</summary><ul>
      ${matches.map(({ topic, lesson }) => `<li><a href="${link(lesson.id)}/${topic.id}">${topic.id} · ${escape(topic.sourceTitle)}</a><small> · ${escape(lesson.title)}</small></li>`).join('')}
    </ul></details>`;
  }).filter(Boolean);
  main.querySelector('#coverage-results').innerHTML = groups.join('') || '<p role="status">No matching lecture topics.</p>';
}

function stopListening() {
  if (!reading) return;
  reading = 0;
  window.speechSynthesis.cancel();
  main.querySelectorAll('.speaking').forEach(element => element.classList.remove('speaking'));
  const button = main.querySelector('[data-action="listen"]');
  if (button) button.textContent = 'Listen to notes';
}

function listen(button) {
  if (reading) {
    stopListening();
    return;
  }
  if (!('speechSynthesis' in window)) return;
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('en-IN', { granularity: 'sentence' }) : null;
  const parts = [...main.querySelectorAll('[data-read]')].flatMap(element => {
    const sentences = segmenter ? [...segmenter.segment(element.textContent)].map(sentence => sentence.segment) : [element.textContent];
    return sentences.map(text => ({ element, text: text.trim() })).filter(part => part.text);
  });
  const token = Date.now();
  reading = token;
  button.textContent = 'Stop listening';
  const play = i => {
    if (reading !== token) return;
    parts[i - 1]?.element.classList.remove('speaking');
    const part = parts[i];
    if (!part) {
      stopListening();
      return;
    }
    part.element.classList.add('speaking');
    const speech = new SpeechSynthesisUtterance(part.text);
    speech.lang = 'en-IN';
    speech.rate = state.rate;
    speech.onend = () => play(i + 1);
    speech.onerror = () => { if (reading === token) stopListening(); };
    window.speechSynthesis.speak(speech);
  };
  play(0);
}

function renderRoute() {
  stopListening();
  route = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [view, id, target] = route;
  const lesson = lessonById[id];
  quizDraft = [];
  reviewFeedback = null;
  reviewId = null;
  let focusTarget = main;
  if (view === 'lesson' && lesson) {
    const firstPending = lesson.quiz.findIndex(question => !Object.hasOwn(state.lessonAnswers, question));
    quizIndex = firstPending < 0 ? lesson.quiz.length : firstPending;
    state.last = id;
    save();
    lessonView(lesson);
    if (target === 'quiz') focusTarget = main.querySelector('#quiz-panel');
    else if (target) focusTarget = document.getElementById(`clip-${target}`) || main;
  } else if (view === 'revision') revision();
  else if (view === 'coverage') coverage();
  else if (view === 'boss') examView();
  else if (view === 'redo') redo();
  else journey();
  updateBar();
  if (focusTarget === main) window.scrollTo(0, 0);
  else focusTarget.scrollIntoView({ block: 'start' });
  focusTarget.focus({ preventScroll: true });
}

function choose(option) {
  const [view, lessonId] = route;
  if (view === 'boss' && !state.submitted) {
    const question = questions[final[state.examIndex]];
    const selected = state.exam[question.id] || [];
    state.exam[question.id] = selected.includes(option) ? selected.filter(i => i !== option) :
      question.correct.length > 1 ? [...selected, option] : [option];
    save();
    examView();
    focusQuizControl(`[data-action="option"][data-index="${option}"]`);
    return;
  }
  const lesson = lessonById[lessonId];
  const id = view === 'redo' ? reviewId : lesson?.quiz[quizIndex];
  const question = questions[id];
  if (!question || (view === 'redo' ? reviewFeedback : state.lessonAnswers[id])) return;
  const multiple = question.correct.length > 1;
  quizDraft = multiple ? (quizDraft.includes(option) ? quizDraft.filter(i => i !== option) : [...quizDraft, option]) : [option];
  if (!multiple) {
    if (view === 'redo') reviewFeedback = record(id, quizDraft, true);
    else record(id, quizDraft);
  }
  if (view === 'redo') redo();
  else drawLessonQuiz(lesson);
  const next = view === 'redo' ? 'redo-next' : 'quiz-next';
  focusQuizControl(multiple ? `[data-action="option"][data-index="${option}"]` : `[data-action="${next}"]`);
}

function changeQuizIndex(lesson, index) {
  quizDraft = [];
  quizIndex = index;
  drawLessonQuiz(lesson);
  focusQuizControl('.quiz button:not(:disabled)');
}

function moveExam(index) {
  if (index < 0 || index >= final.length) return;
  state.examIndex = index;
  save();
  examView();
  focusQuizControl('.quiz .option');
}

document.addEventListener('click', event => {
  const skip = event.target.closest('.skip');
  if (skip) {
    event.preventDefault();
    main.focus();
    return;
  }
  const quizLink = event.target.closest('#quiz-link');
  if (quizLink && quizLink.hash === location.hash) {
    event.preventDefault();
    const panel = document.querySelector('#quiz-panel');
    panel.scrollIntoView({ block: 'start' });
    panel.focus({ preventScroll: true });
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const lesson = lessonById[route[1]];
  const action = button.dataset.action;
  switch (action) {
    case 'option': choose(Number(button.dataset.index)); break;
    case 'quiz-back': changeQuizIndex(lesson, Math.max(0, quizIndex - 1)); break;
    case 'quiz-next': changeQuizIndex(lesson, quizIndex + 1); break;
    case 'quiz-review': changeQuizIndex(lesson, 0); break;
    case 'quiz-check':
      if (quizDraft.length) {
        record(lesson.quiz[quizIndex], quizDraft);
        drawLessonQuiz(lesson);
        focusQuizControl('[data-action="quiz-next"]');
      }
      break;
    case 'redo-check':
      if (quizDraft.length) {
        reviewFeedback = record(reviewId, quizDraft, true);
        redo();
        focusQuizControl('[data-action="redo-next"]');
      }
      break;
    case 'redo-next': {
      const ids = Object.keys(state.mistakes);
      const current = ids.indexOf(reviewId);
      reviewId = ids.length ? ids[(current + 1) % ids.length] : null;
      reviewFeedback = null;
      redo();
      focusQuizControl('.quiz .option');
      break;
    }
    case 'exam-prev': moveExam(state.examIndex - 1); break;
    case 'exam-next': moveExam(state.examIndex + 1); break;
    case 'exam-jump': moveExam(Number(button.dataset.index)); break;
    case 'exam-submit': {
      const results = scoreExam();
      const unanswered = results.filter(result => !result.selected.length).length;
      if (unanswered && !window.confirm(`Submit with ${unanswered} unanswered ${unanswered === 1 ? 'question' : 'questions'}?`)) break;
      const score = results.filter(result => result.ok).length;
      for (const { question, ok } of results) {
        if (ok) {
          delete state.mistakes[question.id];
          state.mastery[question.id] = true;
        } else state.mistakes[question.id] = true;
      }
      state.best = Math.max(score, state.best ?? 0);
      state.submitted = true;
      save();
      examView();
      updateBar();
      main.focus();
      window.scrollTo(0, 0);
      break;
    }
    case 'exam-retake':
      state.exam = {};
      state.examIndex = 0;
      state.submitted = false;
      save();
      examView();
      focusQuizControl('.quiz .option');
      break;
    case 'sound':
      state.sound = !state.sound;
      save();
      updateBar();
      if (state.sound) tone(true);
      break;
    case 'listen': listen(button); break;
    case 'reset':
      if (window.confirm('Reset the notes, quiz and test progress saved in this browser?')) {
        state = defaultState();
        save();
        renderRoute();
      }
      break;
  }
});

document.addEventListener('change', event => {
  if (event.target.id === 'rate') {
    state.rate = Number(event.target.value);
    save();
    if (reading) {
      stopListening();
      listen(main.querySelector('[data-action="listen"]'));
    }
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'coverage-search') drawCoverage(event.target.value);
});

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  const letter = 'abcd'.indexOf(key);
  if (key === 'm') location.hash = '/';
  else if (key === 'l') main.querySelector('[data-action="listen"]:enabled')?.click();
  else if (letter >= 0 && key.length === 1) {
    const option = main.querySelector(`[data-action="option"][data-index="${letter}"]:enabled`);
    if (option) {
      event.preventDefault();
      option.click();
    }
  }
});

window.addEventListener('hashchange', renderRoute);
renderRoute();

