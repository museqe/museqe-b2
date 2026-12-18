/**
 * Банк заданий для тренажёра предложений. setup() заливает его на лист tasks, если тот пуст.
 * Дальше задания живут в таблице: добавлять и править их можно прямо там (колонки ru, en, focus, note).
 * Правка текста в колонке ru обнуляет прогресс по этому заданию.
 * Подобраны по итогам диагностики 2026-12-18: времена, управление глаголов, условные, мелкие слова.
 */

const TASKS_TENSES_ = [
  ['Я уже отправил вам презентацию.', "I've already sent you the presentation.", 'tenses', '«Уже» без точного времени — Present Perfect: have + третья форма.'],
  ['Мы запустили этот продукт в прошлом году.', 'We launched this product last year.', 'tenses', 'Названо точное время в прошлом — Past Simple. Перед last year предлог не нужен.'],
  ['Я работаю над этим отчётом с понедельника.', "I've been working on this report since Monday.", 'tenses', 'Началось раньше и ещё идёт — have been + -ing, с since.'],
  ['Вы когда-нибудь работали с зарубежными клиентами?', 'Have you ever worked with international clients?', 'tenses', '«Когда-нибудь» (ever) — Present Perfect.'],
  ['Когда вы позвонили, я был на встрече.', 'When you called, I was in a meeting.', 'tenses', 'Оба действия в прошлом — обе формы прошедшие.'],
  ['Он сказал, что пришлёт договор в пятницу.', 'He said he would send the contract on Friday.', 'tenses', 'После said будущее сдвигается: will → would.'],
  ['Клиент спросил, когда мы закончим.', 'The client asked when we would finish.', 'tenses', 'В косвенном вопросе порядок слов прямой, will → would.'],
  ['Мы ещё не получили ответ.', "We haven't received a reply yet.", 'tenses', '«Ещё не» (not … yet) — Present Perfect.'],
  ['Я только что закончил созвон с командой.', "I've just finished a call with the team.", 'tenses', '«Только что» (just) — Present Perfect.'],
  ['На прошлой неделе мы наняли двух разработчиков.', 'We hired two developers last week.', 'tenses', 'Last week — законченное время, Past Simple.'],
  ['Она сказала, что уже видела этот отчёт.', 'She said she had already seen the report.', 'tenses', 'Действие раньше другого прошедшего — had + третья форма.'],
  ['Как только я получу цифры, я обновлю таблицу.', "As soon as I get the numbers, I'll update the spreadsheet.", 'tenses', 'После as soon as, when, until будущее не ставится — только настоящее.'],
  ['Сколько времени вы уже работаете в этой сфере?', 'How long have you been working in this field?', 'tenses', 'How long о том, что ещё продолжается — have been + -ing.'],
  ['Я не знал, что встречу перенесли.', "I didn't know the meeting had been moved.", 'tenses', 'Перенесли раньше, чем я «не знал» — had been + третья форма.'],
  ['В последнее время продажи растут.', 'Sales have been growing recently.', 'tenses', 'Recently, lately — have been + -ing.'],
  ['Я думал, что ты уже ушёл.', 'I thought you had already left.', 'tenses', 'После thought более раннее действие — had + третья форма.']
];

const TASKS_VERBS_ = [
  ['Мне нужно, чтобы вы подписали договор сегодня.', 'I need you to sign the contract today.', 'verb_patterns', 'Need / want + кто + to do. Никакого that.'],
  ['Я хочу, чтобы команда закончила это до среды.', 'I want the team to finish this by Wednesday.', 'verb_patterns', 'Want + кто + to do. Срок — by.'],
  ['Я предлагаю обсудить это завтра.', 'I suggest discussing this tomorrow.', 'verb_patterns', 'После suggest — форма на -ing, не to.'],
  ['Он попросил меня подготовить отчёт.', 'He asked me to prepare a report.', 'verb_patterns', 'Ask + кого + to do.'],
  ['Давайте обсудим бюджет.', "Let's discuss the budget.", 'verb_patterns', 'Discuss — сразу что, без about.'],
  ['Я жду вашего ответа.', "I'm waiting for your reply.", 'verb_patterns', 'Wait for + чего. Без for нельзя.'],
  ['Это поможет нам сократить расходы.', 'This will help us reduce costs.', 'verb_patterns', 'Help + кому + глагол. Перед «кому» предлог не нужен.'],
  ['Я с нетерпением жду возможности поработать с вами.', 'I look forward to working with you.', 'verb_patterns', 'Look forward to + -ing: здесь to — предлог.'],
  ['Вы не против, если я задам вопрос?', 'Do you mind if I ask a question?', 'verb_patterns', 'Do you mind if I + настоящее.'],
  ['Мы решили отложить запуск.', 'We decided to postpone the launch.', 'verb_patterns', 'После decide — to + глагол.'],
  ['Он объяснил мне, как работает система.', 'He explained to me how the system works.', 'verb_patterns', 'Explain to + кому. После how порядок слов прямой.'],
  ['Я рекомендую начать с небольшого теста.', 'I recommend starting with a small test.', 'verb_patterns', 'После recommend — форма на -ing.'],
  ['Позвольте мне показать вам пример.', 'Let me show you an example.', 'verb_patterns', 'Let me + глагол без to.'],
  ['Я привык работать удалённо.', "I'm used to working remotely.", 'verb_patterns', 'Be used to + -ing — «привык». Не путать с used to do — «раньше делал».'],
  ['Напомните мне, пожалуйста, отправить счёт.', 'Please remind me to send the invoice.', 'verb_patterns', 'Remind + кому + to do.'],
  ['Мы закончили тестировать новую версию.', "We've finished testing the new version.", 'verb_patterns', 'После finish — форма на -ing.']
];

const TASKS_COND_ = [
  ['Если бы у нас был больший бюджет, мы бы наняли ещё одного человека.', 'If we had a bigger budget, we would hire one more person.', 'conditionals', '«Если бы» про сейчас: if + прошедшее, в главной части would + глагол.'],
  ['Если бы я знал об этом вчера, я бы вам сказал.', 'If I had known about this yesterday, I would have told you.', 'conditionals', '«Если бы» про прошлое: if + had + третья форма, would have + третья форма.'],
  ['Если клиент согласится, мы начнём в понедельник.', "If the client agrees, we'll start on Monday.", 'conditionals', 'Реальное будущее: после if — настоящее, will только в главной части.'],
  ['На вашем месте я бы обсудил это с руководителем.', 'If I were you, I would discuss this with your manager.', 'conditionals', 'Готовая формула совета: If I were you, I would…'],
  ['Мы бы закончили вовремя, если бы не изменились требования.', "We would have finished on time if the requirements hadn't changed.", 'conditionals', 'Упущенное в прошлом: would have + третья форма, if + had + третья форма.'],
  ['Если у вас будут вопросы, дайте мне знать.', 'If you have any questions, let me know.', 'conditionals', 'После if будущее не ставится: if you have.'],
  ['Что бы вы сделали, если бы проект провалился?', 'What would you do if the project failed?', 'conditionals', 'Воображаемая ситуация: would do, if + прошедшее.'],
  ['Жаль, что я не начал раньше.', 'I wish I had started earlier.', 'conditionals', 'Сожаление о прошлом: I wish + had + третья форма.'],
  ['Если бы я был руководителем, я бы изменил этот процесс.', 'If I were the manager, I would change this process.', 'conditionals', 'В «если бы» со всеми лицами — were.'],
  ['Мы не сможем запуститься, пока не исправим эту ошибку.', "We won't be able to launch until we fix this bug.", 'conditionals', 'После until — настоящее и без отрицания.']
];

const TASKS_SMALL_ = [
  ['Мне нужно получить ответ до пятницы.', 'I need to get an answer by Friday.', 'prepositions', 'Крайний срок — by. Until — когда действие длится до момента.'],
  ['Встреча начнётся в три часа в понедельник.', "The meeting starts at three o'clock on Monday.", 'prepositions', 'Время — at, день — on.'],
  ['У нас мало времени, но есть несколько вариантов.', 'We have little time, but we have a few options.', 'quantifiers', 'Little / few — «мало». A few — «несколько». Time неисчисляемое — little.'],
  ['Я буду в отпуске до конца месяца.', "I'll be on vacation until the end of the month.", 'prepositions', 'Действие длится до момента — until.'],
  ['У нас не так много информации об этом клиенте.', "We don't have much information about this client.", 'quantifiers', 'Information неисчисляемое: much, а не many, и без -s.'],
  ['Я отвечаю за этот проект.', "I'm responsible for this project.", 'prepositions', 'Responsible for.'],
  ['Эти цифры отличаются от прошлого отчёта.', 'These figures are different from the last report.', 'prepositions', 'Different from. Множественное число — these.'],
  ['Это зависит от бюджета.', 'It depends on the budget.', 'prepositions', 'Depend on, не from.'],
  ['Я пришлю вам письмо после созвона.', "I'll send you an email after the call.", 'articles', 'Письмо любое, новое — an. Созвон конкретный, о котором оба знают — the.'],
  ['Мало кто знает об этой функции.', 'Few people know about this feature.', 'quantifiers', 'Few без артикля — «мало». People — множественное: know.']
];

/** Чередует темы, чтобы в одной сессии встречались разные. */
function interleave_(groups) {
  const out = [];
  const max = Math.max.apply(null, groups.map(function (g) { return g.length; }));
  for (let i = 0; i < max; i++) {
    groups.forEach(function (g) { if (g[i]) out.push(g[i]); });
  }
  return out;
}

const TASKS = interleave_([TASKS_TENSES_, TASKS_VERBS_, TASKS_COND_, TASKS_SMALL_]);
