// Finalized item text; the source attention item is intentionally excluded.
export const STUDY2_SCALES = Object.freeze({
  "version": "study2-scales-20261208-v1",
  "source_name": "【2026.12.08】黄蕊-研究二实验量表条目（正式施测纯净版）.docx",
  "source_sha256": "2c7fed194fd93baa1b72855e363d48cf3697f5a3255c1f9b5a20188ee972bff2",
  "scales": {
    "ai_literacy": {
      "researcher_label": "AI素养实际应用能力（7题）",
      "intro": "请在1（非常不同意）至7（非常同意）的范围内，选择您对每条陈述的同意程度。以下陈述反映您对自身人工智能（AI）能力的自我评估。答案没有对错之分，请根据自身实际情况如实作答。",
      "lead_in": "",
      "min": 1,
      "max": 7,
      "options": [
        {
          "value": 1,
          "label": "非常不同意"
        },
        {
          "value": 2,
          "label": "不同意"
        },
        {
          "value": 3,
          "label": "有点不同意"
        },
        {
          "value": 4,
          "label": "中立"
        },
        {
          "value": 5,
          "label": "有点同意"
        },
        {
          "value": 6,
          "label": "同意"
        },
        {
          "value": 7,
          "label": "非常同意"
        }
      ],
      "questions": [
        {
          "id": "q1",
          "text": "我能举出日常生活或工作中可能接触AI的例子。"
        },
        {
          "id": "q2",
          "text": "我能列举由AI支持的技术应用实例。"
        },
        {
          "id": "q3",
          "text": "我能判断自己使用的工具或技术是否由AI支持。"
        },
        {
          "id": "q4",
          "text": "我能判断自己专业领域中的某个问题是否既能够、也应该使用AI方法解决。"
        },
        {
          "id": "q5",
          "text": "我能举出使用AI辅助自然语言处理或理解技术的应用例子。"
        },
        {
          "id": "q6",
          "text": "我能解释为什么AI近年来变得越来越重要。"
        },
        {
          "id": "q7",
          "text": "我能批判性地评价AI在至少一个学科领域中的应用及其影响。"
        }
      ]
    },
    "manipulation_check": {
      "researcher_label": "生成式AI使用行为（12题）",
      "intro": "请回想刚才完成的10轮AI辅助喂养任务。以下题目描述了您在喂养过程中使用AI助手的具体行为。请根据刚才的实际操作与互动情况，判断这些行为的发生频率。",
      "lead_in": "",
      "min": 1,
      "max": 5,
      "options": [
        {
          "value": 1,
          "label": "几乎从不"
        },
        {
          "value": 2,
          "label": ""
        },
        {
          "value": 3,
          "label": ""
        },
        {
          "value": 4,
          "label": ""
        },
        {
          "value": 5,
          "label": "几乎总是"
        }
      ],
      "questions": [
        {
          "id": "q1",
          "text": "我会自己设计提示词，让AI给出我需要的结果。"
        },
        {
          "id": "q2",
          "text": "AI给出结果后，我会认真、带着批判的眼光审视它。"
        },
        {
          "id": "q3",
          "text": "我会修改向AI提出的问题或提示词，让它给出更合适的结果。"
        },
        {
          "id": "q4",
          "text": "我会让AI改进我最初拟定的方案或答案。"
        },
        {
          "id": "q5",
          "text": "我发现了AI输出结果中的错误。"
        },
        {
          "id": "q6",
          "text": "我放弃使用AI的输出结果。"
        },
        {
          "id": "q7",
          "text": "我在没有或仅有少量AI帮助的情况下，完成了任务中的某一部分。"
        },
        {
          "id": "q8",
          "text": "我发现AI的输出结果并不完美。"
        },
        {
          "id": "q9",
          "text": "我直接把任务要求或问题描述复制给AI寻求帮助。"
        },
        {
          "id": "q10",
          "text": "我直接把AI输出的内容复制过来，作为任务解决方案的一部分。"
        },
        {
          "id": "q11",
          "text": "我把大部分时间花在了与AI互动上。"
        },
        {
          "id": "q12",
          "text": "我基本直接采用了AI的输出内容，没有做太大的改动。"
        }
      ]
    },
    "agency": {
      "researcher_label": "代理感（13题）",
      "intro": "以下陈述涉及您在此前10轮AI辅助喂养过程中，对自己行动的实际感受。请仅回想这10轮喂养过程，不包括之后的独立测试，并根据当时的真实体验作答。",
      "lead_in": "",
      "min": 1,
      "max": 7,
      "options": [
        {
          "value": 1,
          "label": "强烈不同意"
        },
        {
          "value": 2,
          "label": ""
        },
        {
          "value": 3,
          "label": ""
        },
        {
          "value": 4,
          "label": ""
        },
        {
          "value": 5,
          "label": ""
        },
        {
          "value": 6,
          "label": ""
        },
        {
          "value": 7,
          "label": "强烈同意"
        }
      ],
      "questions": [
        {
          "id": "q1",
          "text": "我完全掌控着自己所做的事情。"
        },
        {
          "id": "q2",
          "text": "我感觉自己只是某人或某物手中操控的工具。"
        },
        {
          "id": "q3",
          "text": "我的行动似乎并不是出于我的本意，而是自己发生的。"
        },
        {
          "id": "q4",
          "text": "这件事从头到尾都是我自己主导完成的。"
        },
        {
          "id": "q5",
          "text": "我感觉自己行动产生的结果，似乎与我的行动没有合乎逻辑的联系。"
        },
        {
          "id": "q6",
          "text": "我的动作是自动发生的，仿佛身体会自行做出这些动作。"
        },
        {
          "id": "q7",
          "text": "我的行动所产生的结果通常会让我感到意外。"
        },
        {
          "id": "q8",
          "text": "我做的所有事，都完全出于自己的意愿。"
        },
        {
          "id": "q9",
          "text": "是否行动以及何时行动，这一决定权在我手中。"
        },
        {
          "id": "q10",
          "text": "我所做的事情实际上没有一件是出于自愿的。"
        },
        {
          "id": "q11",
          "text": "在行动过程中，我感觉自己像一个被遥控的机器人。"
        },
        {
          "id": "q12",
          "text": "我的行为从始至终都是由我自己规划的。"
        },
        {
          "id": "q13",
          "text": "我对自己行动带来的所有结果，负有完全的责任。"
        }
      ]
    },
    "psychological_ownership": {
      "researcher_label": "心理所有权（3题）",
      "intro": "请回想刚才完成的10轮AI辅助喂养任务。以下题目中的“这份任务成果”，指您在10轮喂养任务中实际使用的全部食谱组成的整体。请根据您对这份任务成果的实际感受作答。",
      "lead_in": "",
      "min": 1,
      "max": 7,
      "options": [
        {
          "value": 1,
          "label": "强烈不同意"
        },
        {
          "value": 2,
          "label": ""
        },
        {
          "value": 3,
          "label": ""
        },
        {
          "value": 4,
          "label": ""
        },
        {
          "value": 5,
          "label": ""
        },
        {
          "value": 6,
          "label": ""
        },
        {
          "value": 7,
          "label": "强烈同意"
        }
      ],
      "questions": [
        {
          "id": "q1",
          "text": "我觉得这份任务成果就是我的。"
        },
        {
          "id": "q2",
          "text": "这份任务成果让我有很强的“属于自己”的感觉。"
        },
        {
          "id": "q3",
          "text": "我感觉自己是这份任务成果的拥有者。"
        }
      ]
    },
    "learning_gain": {
      "researcher_label": "认知性主观学习获得感（5题）",
      "intro": "请回想刚才完成的10轮AI辅助喂养任务。以下题目中的“相关内容”，指喂养任务中的植物组合及相关喂养规律。请根据这次任务结束后的实际感受作答。",
      "lead_in": "在这次经历之后……",
      "min": 1,
      "max": 6,
      "options": [
        {
          "value": 1,
          "label": "完全不同意"
        },
        {
          "value": 2,
          "label": ""
        },
        {
          "value": 3,
          "label": ""
        },
        {
          "value": 4,
          "label": ""
        },
        {
          "value": 5,
          "label": ""
        },
        {
          "value": 6,
          "label": "完全同意"
        }
      ],
      "questions": [
        {
          "id": "q1",
          "text": "我了解了更多相关内容。"
        },
        {
          "id": "q2",
          "text": "我预计自己会记住相关内容。"
        },
        {
          "id": "q3",
          "text": "我原有的相关知识退化了。"
        },
        {
          "id": "q4",
          "text": "我清楚地理解相关内容。"
        },
        {
          "id": "q5",
          "text": "我学到了东西。"
        }
      ]
    }
  },
  "graphics": {
    "intro": "接下来请完成几道简单的图形判断题，判断上下两组符号是否完全相同。",
    "questions": [
      {
        "id": "q1",
        "left": "▲●■★",
        "right": "▲●■☆"
      },
      {
        "id": "q2",
        "left": "○□♦▲",
        "right": "○□♦▲"
      },
      {
        "id": "q3",
        "left": "★☆●■",
        "right": "★☆●■"
      },
      {
        "id": "q4",
        "left": "◇♣△○",
        "right": "◇♠△○"
      },
      {
        "id": "q5",
        "left": "■▲☆♦",
        "right": "▲■☆♦"
      }
    ],
    "options": [
      {
        "value": "相同",
        "label": "相同"
      },
      {
        "value": "不同",
        "label": "不同"
      }
    ],
    "source": "existing FILLER_QUESTIONS"
  }
});
