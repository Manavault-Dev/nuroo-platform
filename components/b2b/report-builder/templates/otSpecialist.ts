import type { Lang, Section } from '../reportBuilderTypes'

export const otSpecialistTemplates: Record<Lang, Section[]> = {
  ru: [
    {
      id: 'sensory',
      options: [
        'Сенсорные реакции стали более адаптивными',
        'Снизилась гиперчувствительность к стимулам',
        'Работаем над сенсорной регуляцией',
        'Ребёнок лучше переносит разные сенсорные ощущения',
      ],
    },
    {
      id: 'gross_motor',
      options: [
        'Крупная моторика развивается хорошо',
        'Наблюдается прогресс в крупной моторике',
        'Работаем над координацией движений',
        'Силовые и скоростные показатели растут',
      ],
    },
    {
      id: 'fine_motor_ot',
      options: [
        'Мелкая моторика хорошо развита',
        'Навыки захвата и манипуляции улучшились',
        'Работаем над точностью движений пальцев',
        'Навыки письма и рисования в процессе развития',
      ],
    },
    {
      id: 'coordination',
      options: [
        'Координация и баланс значительно улучшились',
        'Устойчивость при движении возросла',
        'Работаем над двусторонней координацией',
        'Продолжаем работу над балансом',
      ],
    },
    {
      id: 'daily_living',
      options: [
        'Ребёнок стал более самостоятельным в быту',
        'Осваивает навыки одевания и приёма пищи',
        'Работаем над навыками самообслуживания',
        'Хорошо справляется с возрастными бытовыми задачами',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Упражнения выполнялись дома регулярно',
        'Упражнения выполнялись частично',
        'Требуется включение занятий в режим дня',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Явный прогресс за период',
        'Стабильные улучшения в ключевых областях',
        'Период освоения — прогресс ожидается',
        'Рекомендуется корректировка программы',
      ],
    },
  ],
  en: [
    {
      id: 'sensory',
      options: [
        'Sensory responses have become more adaptive',
        'Hypersensitivity to stimuli has decreased',
        'Working on sensory regulation',
        'Child tolerates different sensory experiences better',
      ],
    },
    {
      id: 'gross_motor',
      options: [
        'Gross motor skills developing well',
        'Progress in gross motor skills observed',
        'Working on movement coordination',
        'Strength and speed indicators improving',
      ],
    },
    {
      id: 'fine_motor_ot',
      options: [
        'Fine motor skills are well developed',
        'Grip and manipulation skills improved',
        'Working on finger movement precision',
        'Writing and drawing skills in development',
      ],
    },
    {
      id: 'coordination',
      options: [
        'Coordination and balance improved significantly',
        'Stability during movement has increased',
        'Working on bilateral coordination',
        'Continuing balance work',
      ],
    },
    {
      id: 'daily_living',
      options: [
        'Child has become more independent in daily tasks',
        'Learning dressing and eating skills',
        'Working on self-care skills',
        'Copes well with age-appropriate daily tasks',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Home exercises done regularly',
        'Home exercises done partially',
        'Activities need to be integrated into daily routine',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Clear progress this period',
        'Stable improvement in key areas',
        'Acquisition period — progress expected',
        'Program adjustment recommended',
      ],
    },
  ],
  ky: [
    {
      id: 'sensory',
      options: [
        'Сенсордук реакциялар адаптивдүү болуп калды',
        'Стимулдарга гиперсезгичтик азайды',
        'Сенсордук жөнгө салуу боюнча иш жүрүт',
        'Бала ар кандай сенсордук сезимдерди жакшы чыдайт',
      ],
    },
    {
      id: 'gross_motor',
      options: [
        'Ири моторика жакшы өнүгүүдө',
        'Ири моторикада прогресс байкалат',
        'Кыймыл координациясы боюнча иш жүрүт',
        'Күч жана ылдамдык көрсөткүчтөрү өсүүдө',
      ],
    },
    {
      id: 'fine_motor_ot',
      options: [
        'Майда моторика жакшы өнүккөн',
        'Кармоо жана манипуляция жакшырды',
        'Манжа кыймылынын так болушу боюнча иш жүрүт',
        'Жазуу жана сүрөт тартуу өнүгүүдө',
      ],
    },
    {
      id: 'coordination',
      options: [
        'Координация жана тең салмак олуттуу жакшырды',
        'Кыймыл учурундагы туруктуулук өстү',
        'Эки жактуу координация боюнча иш жүрүт',
        'Тең салмак боюнча ишти улантабыз',
      ],
    },
    {
      id: 'daily_living',
      options: [
        'Бала күнүмдүк иштерде өз алдынча болуп калды',
        'Кийинүү жана тамак ичүү көндүмдөрүн өздөштүрүүдө',
        'Өзүнө кам көрүү боюнча иш жүрүт',
        'Жашка ылайык күнүмдүк тапшырмаларды жакшы аткарат',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Үй көнүгүүлөрү үзгүлтүксүз аткарылды',
        'Үй көнүгүүлөрү жарым-жартылай аткарылды',
        'Сабактарды күнүмдүк режимге кошуу керек',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Мезгил ичинде ачык прогресс',
        'Негизги багыттарда туруктуу жакшыруу',
        'Өздөштүрүү мезгили — прогресс күтүлөт',
        'Программаны тууралоо сунушталат',
      ],
    },
  ],
}
