import type { Lang, Section } from '../reportBuilderTypes'

export const psychologistTemplates: Record<Lang, Section[]> = {
  ru: [
    {
      id: 'emotional_state',
      options: [
        'Эмоциональный фон стабильный и позитивный',
        'Наблюдаются периоды нестабильности',
        'Работаем над регуляцией эмоций',
        'Значительных изменений пока нет',
      ],
    },
    {
      id: 'anxiety_level',
      options: [
        'Уровень тревожности снизился',
        'Тревожность в пределах нормы для возраста',
        'Повышенная тревожность требует внимания',
        'Ребёнок хорошо справляется с новыми ситуациями',
      ],
    },
    {
      id: 'self_regulation',
      options: [
        'Хорошо управляет своим поведением',
        'Учится справляться с трудными эмоциями',
        'Требуется поддержка в стрессовых ситуациях',
        'Наблюдается прогресс в саморегуляции',
      ],
    },
    {
      id: 'social_skills',
      options: [
        'Легко выстраивает отношения со сверстниками',
        'В процессе освоения социальных норм',
        'Нуждается в помощи при конфликтах',
        'Хорошо взаимодействует со взрослыми',
      ],
    },
    {
      id: 'cognitive',
      options: [
        'Внимание и память развиваются хорошо',
        'Трудности с концентрацией — работаем над этим',
        'Мышление и речь соответствуют возрасту',
        'Наблюдается прогресс в учебных навыках',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Рекомендации выполнялись регулярно',
        'Рекомендации выполнялись частично',
        'Требуется больше поддержки от семьи',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Заметен явный прогресс за период',
        'Прогресс есть, движемся в нужном направлении',
        'Период стабилизации — продолжаем работу',
        'Рекомендуется увеличить частоту сессий',
      ],
    },
  ],
  en: [
    {
      id: 'emotional_state',
      options: [
        'Emotional background is stable and positive',
        'Periods of instability observed',
        'Working on emotional regulation',
        'No significant changes yet',
      ],
    },
    {
      id: 'anxiety_level',
      options: [
        'Anxiety level has decreased',
        'Anxiety within normal range for age',
        'Elevated anxiety requires attention',
        'Child copes well with new situations',
      ],
    },
    {
      id: 'self_regulation',
      options: [
        'Good control over own behavior',
        'Learning to cope with difficult emotions',
        'Needs support in stressful situations',
        'Progress in self-regulation observed',
      ],
    },
    {
      id: 'social_skills',
      options: [
        'Easily builds relationships with peers',
        'In the process of learning social norms',
        'Needs help with conflicts',
        'Good interaction with adults',
      ],
    },
    {
      id: 'cognitive',
      options: [
        'Attention and memory developing well',
        'Concentration difficulties — working on it',
        'Thinking and speech appropriate for age',
        'Progress in learning skills observed',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Recommendations followed regularly',
        'Recommendations followed partially',
        'More family support needed',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Clear progress observed this period',
        'Making progress in the right direction',
        'Stabilization period — continuing work',
        'Recommend increasing session frequency',
      ],
    },
  ],
  ky: [
    {
      id: 'emotional_state',
      options: [
        'Эмоционалдык фон туруктуу жана позитивдүү',
        'Туруксуздук мезгилдери байкалат',
        'Эмоцияларды жөнгө салуу боюнча иш жүрүт',
        'Азырынча олуттуу өзгөрүүлөр жок',
      ],
    },
    {
      id: 'anxiety_level',
      options: [
        'Тынчсыздануу деңгээли төмөндөдү',
        'Тынчсыздануу жаш үчүн нормалдуу',
        'Жогорку тынчсыздануу көңүл буруу талап кылат',
        'Бала жаңы жагдайларды жакшы жеңет',
      ],
    },
    {
      id: 'self_regulation',
      options: [
        'Жүрүм-турумун жакшы башкарат',
        'Кыйын эмоцияларды жеңүүгө үйрөнүүдө',
        'Стресстик жагдайларда колдоо керек',
        'Өзүн-өзү жөнгө салууда прогресс байкалат',
      ],
    },
    {
      id: 'social_skills',
      options: [
        'Курдаштары менен оңой байланыш орнотот',
        'Социалдык нормаларды өздөштүрүп жатат',
        'Конфликттерде жардам керек',
        'Чоңдор менен жакшы өз ара аракеттенет',
      ],
    },
    {
      id: 'cognitive',
      options: [
        'Дикат жана эс жакшы өнүгүүдө',
        'Концентрация кыйынчылыктары — иш жүрүт',
        'Ой жүгүртүү жана сүйлөө жашка ылайык',
        'Окуу көндүмдөрүндө прогресс байкалат',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Сунуштар үзгүлтүксүз аткарылды',
        'Сунуштар жарым-жартылай аткарылды',
        'Үй-бүлөдөн көбүрөөк колдоо керек',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Мезгил ичинде ачык прогресс байкалды',
        'Туура багытта прогресс бар',
        'Туруктандыруу мезгили — ишти улантабыз',
        'Сессиялардын жыштыгын арттырууну сунуштайм',
      ],
    },
  ],
}
