// Серии «Работа над ошибками»: одно правило и десять коротких предложений на него.
// Собраны по журналу mistakes за 18–24 декабря 2026: в mine — реальные ответы, в fix — как надо.
// been и had — по журналу и тренировкам в чате с Claude 24 декабря 2026.
// Порядок серий — по частоте ошибки. id предложения = "t" + djb2(ru), прогресс лежит в progress.cards.
// В журнал mistakes такие проверки пишутся с focus = "drill:<id серии>".
window.DRILLS = [
  {
    id: "been",
    title: "Сделал сам или сделали со мной",
    rule: [
      "Спроси: кто делает? Делаю я сам — have + третья форма, без been: I have sent it.",
      "Сделали со мной или с вещью — have + been + третья форма: I have been sent it, it has been signed.",
      "He, she, it, the client, the report — has. Они и всё во множественном числе — have."
    ],
    formula: "I have paid. / I have been paid.",
    mistakes: [
      ["I have been sent to you the presentation", "I have sent you the presentation"],
      ["I have been already finished the report", "I have already finished the report"],
      ["The report have checked", "The report has been checked"],
      ["The manager weren't sent report yet", "The manager hasn't been sent the report yet"]
    ],
    items: [
      ["Мы уже заплатили.", "We've already paid."],
      ["Нам уже заплатили.", "We've already been paid."],
      ["Я уже отправил отчёт.", "I've already sent the report."],
      ["Мне уже отправили отчёт.", "I've already been sent the report."],
      ["Я ещё не позвонил клиенту.", "I haven't called the client yet."],
      ["Клиенту ещё не позвонили.", "The client hasn't been called yet."],
      ["Договор ещё не подписали.", "The contract hasn't been signed yet."],
      ["Бюджет уже утвердили.", "The budget has already been approved."],
      ["Менеджер ещё не проверил цифры.", "The manager hasn't checked the figures yet."],
      ["Дилеру уже отправили лиды.", "The dealer has already been sent the leads."]
    ]
  },
  {
    id: "had",
    title: "Have или had",
    rule: [
      "Had — только когда в предложении есть второе событие в прошлом, а это случилось раньше него.",
      "Перед had спроси «раньше чего?». Ответа нет — ставь have или has.",
      "Второе событие остаётся в простом прошедшем: when I called, when he arrived."
    ],
    formula: "He has left. / When I called, he had left.",
    mistakes: [
      ["We had not been paid for ads yet", "We haven't been paid for the ads yet"],
      ["When I called the bill has been payed", "When I called, the bill had been paid"],
      ["When client came the contract had not signed yet", "When the client came, the contract had not been signed yet"]
    ],
    items: [
      ["Он уже ушёл.", "He has already left."],
      ["Когда я позвонил, он уже ушёл.", "When I called, he had already left."],
      ["Машину уже продали.", "The car has already been sold."],
      ["Когда клиент приехал, машину уже продали.", "When the client arrived, the car had already been sold."],
      ["Нам ещё не заплатили за рекламу.", "We haven't been paid for the ads yet."],
      ["Когда я позвонил, нам ещё не заплатили.", "When I called, we hadn't been paid yet."],
      ["Отчёт ещё не проверили.", "The report hasn't been checked yet."],
      ["Когда директор спросил, отчёт уже проверили.", "When the director asked, the report had already been checked."],
      ["Когда я пришёл, встреча уже началась.", "When I arrived, the meeting had already started."],
      ["Когда мы запустили рекламу, бюджет уже потратили.", "When we launched the ads, the budget had already been spent."]
    ]
  },
  {
    id: "give",
    title: "Send, give, show: кому → что",
    rule: [
      "После send, give, show, tell сначала идёт «кому», потом «что» — и без to.",
      "Если сначала «что», тогда перед «кому» нужен to: send the file to you.",
      "Чего не бывает: send to you the file."
    ],
    formula: "send you the file",
    mistakes: [
      ["I sent to you presentation already", "I already sent you the presentation"],
      ["I have been sent to you the presentation", "I have sent you the presentation"]
    ],
    items: [
      ["Пришлите мне файл, пожалуйста.", "Please send me the file."],
      ["Я пришлю вам счёт завтра.", "I'll send you the invoice tomorrow."],
      ["Покажите мне отчёт.", "Show me the report."],
      ["Он дал мне свой номер.", "He gave me his number."],
      ["Я покажу вам пример.", "I'll show you an example."],
      ["Она прислала нам договор вчера.", "She sent us the contract yesterday."],
      ["Можете дать мне пять минут?", "Can you give me five minutes?"],
      ["Я отправил клиенту презентацию.", "I sent the client the presentation."],
      ["Расскажите мне о проекте.", "Tell me about the project."],
      ["Я уже отправил вам ссылку.", "I've already sent you the link."]
    ]
  },
  {
    id: "perfect",
    title: "Сделал: have sent или sent",
    rule: [
      "Сделал, и важен результат сейчас (уже, только что, ещё не) — have + третья форма: I have sent.",
      "Сказано, когда это было (вчера, в понедельник, в прошлом году) — простое прошедшее: I sent.",
      "Had sent — только «раньше другого события в прошлом». Have been sent — это «меня отправили»."
    ],
    formula: "I have sent it. / I sent it yesterday.",
    mistakes: [
      ["I had sent you presentation", "I've already sent you the presentation"],
      ["I have been sent to you the presentation", "I have sent you the presentation"],
      ["I had launch this product last year", "We launched this product last year"]
    ],
    items: [
      ["Я уже закончил отчёт.", "I've already finished the report."],
      ["Я закончил отчёт вчера.", "I finished the report yesterday."],
      ["Мы уже подписали договор.", "We've already signed the contract."],
      ["Мы подписали договор в понедельник.", "We signed the contract on Monday."],
      ["Я только что отправил письмо.", "I've just sent the email."],
      ["Клиент ещё не ответил.", "The client hasn't replied yet."],
      ["Мы наняли его в прошлом году.", "We hired him last year."],
      ["Я уже проверил цифры.", "I've already checked the figures."],
      ["Он позвонил мне сегодня утром.", "He called me this morning."],
      ["Вы уже видели новый дизайн?", "Have you seen the new design yet?"]
    ]
  },
  {
    id: "needto",
    title: "Нужно, чтобы вы сделали",
    rule: [
      "«Чтобы» не переводится. Need, want, ask + кто + to + глагол.",
      "«Кто» — в форме me, you, him, her, us, them. Перед вторым глаголом всегда to.",
      "Не your sign и не a sign of: sign здесь глагол."
    ],
    formula: "I need you to sign it",
    mistakes: [
      ["I need your sign in contract today", "I need you to sign the contract today"],
      ["I need you sign to the contract today", "I need you to sign the contract today"],
      ["I need a sign of the document today", "I need you to sign the document today"]
    ],
    items: [
      ["Мне нужно, чтобы вы проверили отчёт.", "I need you to check the report."],
      ["Я хочу, чтобы он позвонил клиенту.", "I want him to call the client."],
      ["Мне нужно, чтобы ты отправил письмо сегодня.", "I need you to send the email today."],
      ["Мы хотим, чтобы вы начали в понедельник.", "We want you to start on Monday."],
      ["Я попросил её подготовить презентацию.", "I asked her to prepare the presentation."],
      ["Клиент хочет, чтобы мы снизили цену.", "The client wants us to lower the price."],
      ["Мне нужно, чтобы команда закончила это сегодня.", "I need the team to finish this today."],
      ["Он попросил меня подписать документ.", "He asked me to sign the document."],
      ["Я хочу, чтобы вы посмотрели этот файл.", "I want you to look at this file."],
      ["Нам нужно, чтобы они ответили до пятницы.", "We need them to reply by Friday."]
    ]
  },
  {
    id: "articles",
    title: "A или the перед предметом",
    rule: [
      "Один предмет, который можно посчитать, не стоит «голым» — перед ним всегда есть слово.",
      "Любой, новый, один из многих — a / an: I need an answer.",
      "Конкретный, оба понимают какой — the: sign the contract. Вместо артикля годятся my, your, this, our."
    ],
    formula: "an answer · the contract",
    mistakes: [
      ["I need to get answer by Friday", "I need to get an answer by Friday"],
      ["I already sent presentation to you", "I already sent the presentation to you"],
      ["If we had bigger budget", "If we had a bigger budget"]
    ],
    items: [
      ["У меня есть вопрос.", "I have a question."],
      ["Мне нужен ответ сегодня.", "I need an answer today."],
      ["Откройте презентацию, пожалуйста.", "Please open the presentation."],
      ["Нам нужен новый дизайнер.", "We need a new designer."],
      ["Я прочитал договор.", "I've read the contract."],
      ["У нас есть проблема с сайтом.", "We have a problem with the website."],
      ["Это хорошая идея.", "It's a good idea."],
      ["Клиент хочет скидку.", "The client wants a discount."],
      ["Я отправлю отчёт вечером.", "I'll send the report in the evening."],
      ["У нас большая команда.", "We have a big team."]
    ]
  },
  {
    id: "if2",
    title: "Если бы… то бы",
    rule: [
      "«Если бы» про сейчас или будущее: после if — прошедшее, во второй части — would + глагол.",
      "Не will и не should: «наняли бы» — would hire.",
      "После if слово would не ставится."
    ],
    formula: "If we had time, we would help",
    mistakes: [
      ["If we have a big budget, we should sign a new person", "If we had a bigger budget, we would hire one more person"],
      ["If we had bigger budget we will hire one more person", "If we had a bigger budget, we would hire one more person"]
    ],
    items: [
      ["Если бы у меня было время, я бы помог.", "If I had time, I would help."],
      ["Если бы мы знали причину, мы бы это исправили.", "If we knew the reason, we would fix it."],
      ["Если бы у нас было больше людей, мы бы работали быстрее.", "If we had more people, we would work faster."],
      ["Я бы купил это, если бы это стоило дешевле.", "I would buy it if it cost less."],
      ["Если бы клиент заплатил сегодня, мы бы начали завтра.", "If the client paid today, we would start tomorrow."],
      ["Что бы вы сделали на моём месте?", "What would you do if you were me?"],
      ["Если бы я жил в Лондоне, я бы говорил по-английски каждый день.", "If I lived in London, I would speak English every day."],
      ["Мы бы наняли его, если бы у него был опыт.", "We would hire him if he had experience."],
      ["Если бы у нас был этот инструмент, мы бы экономили время.", "If we had this tool, we would save time."],
      ["Я бы согласился, если бы условия были лучше.", "I would agree if the terms were better."]
    ]
  },
  {
    id: "time",
    title: "Сроки: by, until, last, next",
    rule: [
      "Крайний срок, «не позже» — by: by Friday. Действие длится до момента — until: I'm here until six.",
      "Перед last, next, this предлог не нужен: last week, next month.",
      "День — on, час — at, месяц и год — in."
    ],
    formula: "by Friday · until six · last week",
    mistakes: [
      ["I need to get a reply until Friday", "I need to get a reply by Friday"],
      ["In last week, I focused on…", "Last week, I focused on…"]
    ],
    items: [
      ["Пришлите отчёт до среды.", "Send the report by Wednesday."],
      ["Я буду в офисе до шести.", "I'll be in the office until six."],
      ["На прошлой неделе мы запустили сайт.", "We launched the website last week."],
      ["В следующем месяце мы открываем новый офис.", "We're opening a new office next month."],
      ["Мне нужны цифры к понедельнику.", "I need the figures by Monday."],
      ["Созвон в четверг в десять.", "The call is on Thursday at ten."],
      ["Он в отпуске до пятницы.", "He's on vacation until Friday."],
      ["Мы начали проект в марте.", "We started the project in March."],
      ["Мы закончим к концу месяца.", "We'll finish by the end of the month."],
      ["Я позвонил ему в прошлую пятницу.", "I called him last Friday."]
    ]
  }
];
