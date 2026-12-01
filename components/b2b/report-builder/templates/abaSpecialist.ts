import type { Lang, Section } from '../reportBuilderTypes'

export const abaSpecialistTemplates: Record<Lang, Section[]> = {
  ru: [
    {
      id: 'target_behaviors',
      options: [
        'Целевое поведение улучшилось значительно',
        'Наблюдается постепенное снижение нежелательного поведения',
        'Целевое поведение стабилизируется',
        'Продолжаем работу над коррекцией поведения',
      ],
    },
    {
      id: 'skill_acquisition',
      options: [
        'Новые навыки освоены самостоятельно',
        'Навыки осваиваются при минимальной поддержке',
        'Навыки в процессе освоения с поддержкой',
        'Требуется интенсивная работа над навыками',
      ],
    },
    {
      id: 'prompt_dependency',
      options: [
        'Выполняет задания без подсказок',
        'Снизилась зависимость от вербальных подсказок',
        'Работаем над уменьшением подсказок',
        'Пока требуется полная поддержка',
      ],
    },
    {
      id: 'generalization',
      options: [
        'Переносит навыки в повседневную жизнь',
        'Навыки обобщаются в схожих ситуациях',
        'Генерализация в процессе работы',
        'Требуется помощь в переносе навыков',
      ],
    },
    {
      id: 'communication',
      options: [
        'Коммуникативные навыки растут',
        'Использует функциональную коммуникацию',
        'Работаем над альтернативной коммуникацией',
        'Достигнут прогресс в речевых запросах',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Программа выполнялась дома регулярно',
        'Программа выполнялась частично',
        'Требуется обучение родителей техникам',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Значительный прогресс за период',
        'Устойчивый прогресс в ключевых областях',
        'Период обучения — прогресс ожидается',
        'Рекомендуется пересмотр программы',
      ],
    },
  ],
  en: [
    {
      id: 'target_behaviors',
      options: [
        'Target behavior improved significantly',
        'Gradual reduction in unwanted behavior observed',
        'Target behavior is stabilizing',
        'Continuing behavior modification work',
      ],
    },
    {
      id: 'skill_acquisition',
      options: [
        'New skills acquired independently',
        'Skills being acquired with minimal support',
        'Skills in progress with support',
        'Intensive skill work needed',
      ],
    },
    {
      id: 'prompt_dependency',
      options: [
        'Completes tasks without prompts',
        'Verbal prompt dependency reduced',
        'Working on prompt fading',
        'Full support still required',
      ],
    },
    {
      id: 'generalization',
      options: [
        'Transfers skills to everyday life',
        'Skills generalize to similar situations',
        'Generalization is in progress',
        'Help needed for skill transfer',
      ],
    },
    {
      id: 'communication',
      options: [
        'Communication skills are growing',
        'Uses functional communication',
        'Working on alternative communication',
        'Progress achieved in verbal requests',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Home program followed regularly',
        'Home program followed partially',
        'Parent training in techniques needed',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Significant progress this period',
        'Consistent progress in key areas',
        'Learning period — progress expected',
        'Program review recommended',
      ],
    },
  ],
  ky: [
    {
      id: 'target_behaviors',
      options: [
        'Максаттуу жүрүм-турум олуттуу жакшырды',
        'Каалбаган жүрүм-турумдун акырындап азайышы байкалат',
        'Максаттуу жүрүм-турум туруктанып жатат',
        'Жүрүм-турумду оңдоо боюнча ишти улантабыз',
      ],
    },
    {
      id: 'skill_acquisition',
      options: [
        'Жаңы көндүмдөр өз алдынча өздөштүрүлдү',
        'Минималдуу колдоо менен өздөштүрүлүүдө',
        'Колдоо менен өздөштүрүү процессинде',
        'Интенсивдүү иш талап кылынат',
      ],
    },
    {
      id: 'prompt_dependency',
      options: [
        'Жардамсыз тапшырмаларды аткарат',
        'Оозеки жардамга көзкарандылык азайды',
        'Жардамды азайтуу боюнча иш жүрүт',
        'Азырынча толук колдоо керек',
      ],
    },
    {
      id: 'generalization',
      options: [
        'Күнүмдүк жашоого көндүмдөрдү өткөрөт',
        'Окшош жагдайларда жалпылоо байкалат',
        'Жалпылоо иш процессинде',
        'Көндүмдөрдү өткөрүүдө жардам керек',
      ],
    },
    {
      id: 'communication',
      options: [
        'Коммуникация көндүмдөрү өсүүдө',
        'Функционалдык коммуникацияны колдонот',
        'Альтернативдүү коммуникация боюнча иш жүрүт',
        'Оозеки суроо-талаптарда прогресс жетишилди',
      ],
    },
    {
      id: 'home_practice',
      options: [
        'Үй программасы үзгүлтүксүз аткарылды',
        'Программа жарым-жартылай аткарылды',
        'Ата-энени ыкмаларга үйрөтүү керек',
      ],
    },
    {
      id: 'general_progress',
      options: [
        'Мезгил ичинде олуттуу прогресс',
        'Негизги багыттарда туруктуу прогресс',
        'Окуу мезгили — прогресс күтүлөт',
        'Программаны кайра карап чыгуу сунушталат',
      ],
    },
  ],
}
