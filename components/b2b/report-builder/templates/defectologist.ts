import type { Lang, Section } from '../reportBuilderTypes'

export const defectologistTemplates: Record<Lang, Section[]> = {
  ru: [
    {
      id: 'cognitive_dev',
      options: [
        'Наблюдается прогресс в когнитивном развитии',
        'Мышление и память развиваются по программе',
        'Требуется дополнительная стимуляция развития',
        'Адаптируем программу под темп ребёнка',
      ],
    },
    {
      id: 'perception',
      options: [
        'Хорошо воспринимает и обрабатывает информацию',
        'Восприятие улучшается при структурированной подаче',
        'Работаем над зрительным восприятием',
        'Работаем над слуховым восприятием',
      ],
    },
    {
      id: 'fine_motor',
      options: [
        'Мелкая моторика развита хорошо',
        'Наблюдается прогресс в мелкой моторике',
        'Требуется дополнительная работа над моторикой',
        'Навыки захвата и письма в процессе развития',
      ],
    },
    {
      id: 'learning_activity',
      options: [
        'Хорошо воспринимает учебный материал',
        'Усваивает материал при многократном повторении',
        'Требуется адаптация учебных материалов',
        'Работаем над учебной мотивацией',
      ],
    },
    {
      id: 'communication',
      options: [
        'Речь и коммуникация развиваются',
        'Словарный запас расширяется',
        'Работаем над связной речью',
        'Используем вспомогательные средства коммуникации',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Рекомендации выполнялись регулярно',
        'Рекомендации выполнялись частично',
        'Требуется поддержка семьи в закреплении навыков',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Явный прогресс за период наблюдения',
        'Стабильное движение по программе',
        'Период адаптации — темп индивидуальный',
        'Рекомендуется расширение программы',
      ],
    },
  ],
  en: [
    {
      id: 'cognitive_dev',
      options: [
        'Progress in cognitive development observed',
        'Thinking and memory developing per program',
        'Additional developmental stimulation needed',
        "Adapting program to child's pace",
      ],
    },
    {
      id: 'perception',
      options: [
        'Perceives and processes information well',
        'Perception improves with structured presentation',
        'Working on visual perception',
        'Working on auditory perception',
      ],
    },
    {
      id: 'fine_motor',
      options: [
        'Fine motor skills are well developed',
        'Progress in fine motor skills observed',
        'Additional motor work needed',
        'Grip and writing skills in development',
      ],
    },
    {
      id: 'learning_activity',
      options: [
        'Receives learning material well',
        'Retains material with repeated practice',
        'Adaptation of learning materials needed',
        'Working on learning motivation',
      ],
    },
    {
      id: 'communication',
      options: [
        'Speech and communication are developing',
        'Vocabulary is expanding',
        'Working on connected speech',
        'Using augmentative communication tools',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Recommendations followed regularly',
        'Recommendations followed partially',
        'Family support needed for skill reinforcement',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Clear progress over the observation period',
        'Stable movement through the program',
        'Adjustment period — individual pace',
        'Recommend expanding the program',
      ],
    },
  ],
  ky: [
    {
      id: 'cognitive_dev',
      options: [
        'Когнитивдик өнүгүүдө прогресс байкалат',
        'Ой жүгүртүү жана эс программа боюнча өнүгүүдө',
        'Кошумча өнүктүрүү керек',
        'Программа баланын темпине ылайыкталуда',
      ],
    },
    {
      id: 'perception',
      options: [
        'Маалыматты жакшы кабыл алат',
        'Структуралаштырылган берүүдө кабыл алуу жакшырат',
        'Көрүү кабыл алуу боюнча иш жүрүт',
        'Угуу кабыл алуу боюнча иш жүрүт',
      ],
    },
    {
      id: 'fine_motor',
      options: [
        'Майда моторика жакшы өнүккөн',
        'Майда моторикада прогресс байкалат',
        'Кошумча моторика иши керек',
        'Кармоо жана жазуу көндүмдөрү өнүгүүдө',
      ],
    },
    {
      id: 'learning_activity',
      options: [
        'Окуу материалын жакшы кабыл алат',
        'Кайталоо менен материалды өздөштүрөт',
        'Окуу материалдарын ылайыкташтыруу керек',
        'Окуу мотивациясы боюнча иш жүрүт',
      ],
    },
    {
      id: 'communication',
      options: [
        'Сүйлөө жана байланыш өнүгүүдө',
        'Сөздүк запас кеңейүүдө',
        'Байланыштуу сүйлөө боюнча иш жүрүт',
        'Кошумча коммуникация куралдары колдонулат',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Сунуштар үзгүлтүксүз аткарылды',
        'Сунуштар жарым-жартылай аткарылды',
        'Көндүмдөрдү бекемдөөдө үй-бүлөнүн колдоосу керек',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Байкоо мезгилинде ачык прогресс',
        'Программа боюнча туруктуу кыймыл',
        'Адаптация мезгили — жеке темп',
        'Программаны кеңейтүүнү сунуштайм',
      ],
    },
  ],
}
