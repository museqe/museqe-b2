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
  ['Я думал, что ты уже ушёл.', 'I thought you had already left.', 'tenses', 'После thought более раннее действие — had + третья форма.'],
  ["Я отправил отчёт вчера вечером.","I sent the report yesterday evening.","tenses","Названо время в прошлом (вчера) — Past Simple, без have."],
  ["Мы уже обсудили этот вопрос с клиентом.","We've already discussed this issue with the client.","tenses","«Уже» — Present Perfect. Discuss — без about."],
  ["Я никогда не был в Лондоне.","I've never been to London.","tenses","Опыт за всю жизнь (never, ever) — Present Perfect. «Был в» — been to."],
  ["Он сказал, что занят.","He said he was busy.","tenses","После said настоящее сдвигается в прошедшее: is → was."],
  ["Она сказала, что может прийти завтра.","She said she could come tomorrow.","tenses","После said: can → could."],
  ["Менеджер спросил, закончили ли мы тестирование.","The manager asked if we had finished testing.","tenses","«Ли» в косвенном вопросе — if. Порядок прямой: we had, а не had we."],
  ["Сейчас я работаю над новым проектом.","I'm working on a new project now.","tenses","Идёт сейчас, в этот период — am + -ing. Work on — работать над."],
  ["Обычно я проверяю почту утром.","I usually check my email in the morning.","tenses","Привычка — Present Simple. Утром — in the morning."],
  ["Мы работаем с этим клиентом уже три года.","We've been working with this client for three years.","tenses","Началось раньше и идёт до сих пор — have been + -ing. Срок — for."],
  ["Я позвоню вам, когда вернусь в офис.","I'll call you when I get back to the office.","tenses","После when будущее не ставится: when I get back."],
  ["На следующей неделе я встречаюсь с инвесторами.","I'm meeting the investors next week.","tenses","Договорённость на будущее — am + -ing. Перед next week предлог не нужен."],
  ["Ты уже поговорил с Анной?","Have you talked to Anna yet?","tenses","В вопросе «уже» — обычно yet в конце. Present Perfect."],
  ["Когда вы начали работать в этой компании?","When did you start working at this company?","tenses","С when — всегда Past Simple, не Present Perfect."],
  ["Он сказал, что они уже подписали договор.","He said they had already signed the contract.","tenses","Подписали раньше, чем он сказал — had + третья форма."],
  ["Я раньше работал в банке.","I used to work in a bank.","tenses","«Раньше, а теперь нет» — used to + глагол."],
  ["Мы встретились две недели назад.","We met two weeks ago.","tenses","Ago — время в прошлом, значит Past Simple. Ago ставится после срока."]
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
  ['Мы закончили тестировать новую версию.', "We've finished testing the new version.", 'verb_patterns', 'После finish — форма на -ing.'],
  ["Он предложил перенести встречу на четверг.","He suggested moving the meeting to Thursday.","verb_patterns","Suggest + -ing. Перенести на — move to."],
  ["Я хочу, чтобы вы проверили эти цифры.","I want you to check these figures.","verb_patterns","Want + кто + to do. Никакого that."],
  ["Нам нужно, чтобы дизайнер внёс правки до вечера.","We need the designer to make the changes by tonight.","verb_patterns","Need + кто + to do. Срок — by."],
  ["Пожалуйста, ответьте на это письмо.","Please reply to this email.","verb_patterns","Reply to + что. Или answer + что, без to."],
  ["Мы ждём подтверждения от клиента.","We're waiting for confirmation from the client.","verb_patterns","Wait for + чего."],
  ["Можете помочь мне с презентацией?","Can you help me with the presentation?","verb_patterns","Help + кому + with + чем."],
  ["Я согласен с вами.","I agree with you.","verb_patterns","Agree — глагол: I agree, без am."],
  ["Он отказался подписывать договор.","He refused to sign the contract.","verb_patterns","Refuse + to do."],
  ["Я забыл отправить вам файл.","I forgot to send you the file.","verb_patterns","Forget + to do — забыл сделать. Send + кому + что, без to."],
  ["Мы планируем запустить продукт весной.","We're planning to launch the product in the spring.","verb_patterns","Plan + to do. Время года — in."],
  ["Он избегает отвечать на прямые вопросы.","He avoids answering direct questions.","verb_patterns","Avoid + -ing."],
  ["Я позвоню вам, чтобы обсудить детали.","I'll call you to discuss the details.","verb_patterns","«Чтобы» о цели — to + глагол, не for."],
  ["Она попросила нас прислать предложение до понедельника.","She asked us to send the proposal by Monday.","verb_patterns","Ask + кого + to do. Срок — by."],
  ["Это заставило нас пересмотреть план.","This made us reconsider the plan.","verb_patterns","Make + кого + глагол без to."],
  ["Не забудьте прислать мне счёт.","Don't forget to send me the invoice.","verb_patterns","Forget + to do. Send + кому + что."],
  ["Я бы хотел обсудить сроки.","I'd like to discuss the deadlines.","verb_patterns","Would like + to do. Discuss — без about."]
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
  ['Мы не сможем запуститься, пока не исправим эту ошибку.', "We won't be able to launch until we fix this bug.", 'conditionals', 'После until — настоящее и без отрицания.'],
  ["Если бы у меня было больше времени, я бы учил английский каждый день.","If I had more time, I would study English every day.","conditionals","«Если бы» про сейчас: if + прошедшее, would + глагол."],
  ["Если бы мы запустились раньше, мы бы получили больше клиентов.","If we had launched earlier, we would have got more clients.","conditionals","Упущенное в прошлом: if + had + третья форма, would have + третья форма."],
  ["Если вы отправите файл сегодня, я посмотрю его завтра.","If you send the file today, I'll look at it tomorrow.","conditionals","Реальное будущее: после if — настоящее, will — в главной части."],
  ["Я бы не согласился на такие условия.","I wouldn't agree to these terms.","conditionals","Воображаемое — would + глагол. Согласиться на условия — agree to."],
  ["Если бы клиент не отменил заказ, мы бы выполнили план.","If the client hadn't cancelled the order, we would have met the target.","conditionals","Прошлое, которое не случилось: hadn’t + третья форма, would have + третья форма."],
  ["Жаль, что у нас нет больше разработчиков.","I wish we had more developers.","conditionals","Сожаление о настоящем: I wish + прошедшее."],
  ["Что бы вы изменили, если бы могли?","What would you change if you could?","conditionals","Could — прошедшее от can, в «если бы» про сейчас."],
  ["Если цена вырастет, мы потеряем клиентов.","If the price goes up, we'll lose clients.","conditionals","После if — настоящее: goes up, а не will go up."],
  ["Я бы позвонил вам вчера, если бы знал ваш номер.","I would have called you yesterday if I had known your number.","conditionals","Вчера — прошлое: would have called, if I had known."],
  ["На вашем месте я бы не торопился.","If I were you, I wouldn't rush.","conditionals","Формула совета: If I were you, I would / wouldn’t…"]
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
  ['Мало кто знает об этой функции.', 'Few people know about this feature.', 'quantifiers', 'Few без артикля — «мало». People — множественное: know.'],
  ["Отчёт должен быть готов к концу недели.","The report should be ready by the end of the week.","prepositions","Срок «к концу» — by the end of."],
  ["Я работаю здесь с 2020 года.","I've been working here since 2020.","prepositions","С какого момента — since, сколько времени — for."],
  ["Встреча в среду утром.","The meeting is on Wednesday morning.","prepositions","День недели с частью дня — on: on Wednesday morning."],
  ["У меня есть несколько вопросов.","I have a few questions.","quantifiers","«Несколько» — a few. Без a — «мало»."],
  ["У нас очень мало клиентов в этом регионе.","We have very few clients in this region.","quantifiers","Исчисляемые — few, неисчисляемые — little."],
  ["Нам нужно немного больше времени.","We need a little more time.","quantifiers","Time неисчисляемое: a little — «немного»."],
  ["Я в офисе с девяти до шести.","I'm in the office from nine to six.","prepositions","С … до … — from … to …"],
  ["Он хорошо разбирается в маркетинге.","He's good at marketing.","prepositions","Good at — хорош в чём-то."],
  ["Мы заинтересованы в долгосрочном сотрудничестве.","We're interested in long-term cooperation.","prepositions","Interested in. Be обязательно: we are."],
  ["Я пришлю вам ссылку на документ.","I'll send you the link to the document.","articles","Ссылка и документ конкретные, оба понимают какие — the."]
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
