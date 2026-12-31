import type { ChatMessage, MessageIntentDecode } from "../types";

export interface IntentScenarioHint {
  title?: string;
  hiddenTraps?: string[];
  keyQuestions?: string[];
}

export function inferOpponentSentenceIntent(
  content: string,
  scenario?: IntentScenarioHint,
  trapHint?: string
): MessageIntentDecode {
  const text = content.trim();
  const trap = (trapHint || scenario?.hiddenTraps?.[0] || "").trim();

  if (/名额|最后|大卖|晚了|排老客户|明早|不确认|锁排期|挤一起|留不住/.test(text)) {
    return {
      tag: /明早|晚了|排老客户|不确认|挤一起/.test(text) ? "排期施压" : "制造稀缺",
      intent: trap
        ? `用紧迫感催你快定排期，让你来不及细核关键条款（暗藏风险：${trap}）。`
        : "通过紧迫感和名额紧张催你先表态定排期，压缩你的核验时间。",
    };
  }

  if (/先款后货|财务规定|账期暂时|不走退换|公司规矩|死规定|卡得挺死|松不了/.test(text)) {
    return {
      tag: "规则挡箭",
      intent: "搬出公司规定或财务制度做挡箭牌，把拒绝说成个人没法改，试探你愿不愿意先让步。",
    };
  }

  if (/放心|老客户|没出过事|确定.*再|抽检过|一直都有|一直没事|申请|具体条款等/.test(text)) {
    return {
      tag: "模糊回避",
      intent: trap
        ? `用口头保证或以后再说把核心问题带过去，先不正面摊开底细（暗藏风险：${trap}）。`
        : "用老客户背书或口头保证绕开具体凭证，先不给书面承诺。",
    };
  }

  if (/海运|老外|难听|合同走|没辙|发我看看|开箱视频|全算我头上|没法往下谈|不太信|别这么/.test(text)) {
    return {
      tag: "推责拖延",
      intent: "先否认或把责任往外推，要求你先整理证据，一方面拖延时间，一方面探你手里到底掌握多少实锤。",
    };
  }

  if (/拿样|样品|顺丰|抵扣|好商量|插个小单|验货|阶梯|想办法|AQL/.test(text)) {
    return {
      tag: "条件让步",
      intent: "开始愿意推进合作或松口试单，但想用样品费、返单节奏或阶梯价锁住你的后续承诺。",
    };
  }

  if (/哪家公司|体量|需求量|多少台|什么时候|首批|返单|先说实话|卡哪一点|走货|打算怎么/.test(text)) {
    return {
      tag: "筛选体量",
      intent: "先摸清你的真实店铺规模、单量和要货节奏，判断你是不是正经买家，再决定要让多少步。",
    };
  }

  if (/起订|MOQ|不含税|限价|利润|涨价|亏本|成本|模具费|保证金|保底|线都|开不起来|少不了|按49|旧价格/i.test(text)) {
    return {
      tag: /利润|涨价|亏本|成本|旧价格|原材料/.test(text) ? "成本挡箭" : "锚定条件",
      intent: /利润|涨价|亏本|成本|旧价格|原材料/.test(text)
        ? "先喊成本高、利润薄来堵住你的砍价口，保留后续按返单量再商量的余地。"
        : "先把高门槛和价格锚点钉死，逼你在高起点上往回谈，顺便试探你能接多大单。",
    };
  }

  return {
    tag: "稳住试探",
    intent: trap
      ? `保持观望不亮底牌，继续试探你的底线和下一步动作（暗藏风险：${trap}）。`
      : "保持沟通节奏不轻易松口，继续观察你下一句怎么出招。",
  };
}

export function inferUserSentenceIntent(
  content: string,
  scenario?: { keyQuestions?: string[] }
): MessageIntentDecode {
  const text = content.trim();
  const mainKeyQ = scenario?.keyQuestions?.[0] || "核心条款";

  const hasIdentity =
    /深圳|广州|杭州|宁波|佛山|东莞|义乌|厦门|泉州|公司|团队|店铺|美亚|亚马逊|月销|日出|类目|家居|年/.test(
      text
    );
  const asksPatent = /专利|外观|版权|侵权|pending|证书|认证|UL|FCC|ETL|BQB/i.test(
    text
  );
  const asksFahrenheit = /华氏|摄氏|°F|°C|美规|插头|电压/i.test(text);
  const asksSlot = /几个名额|几家|多少家|独家|控价|最后|保证金/.test(text);
  const asksPriceOrMoq =
    /砍|便宜|降价|低点|底价|300|500|MOQ|起订|试单|折扣|12%|涨价|账期/i.test(
      text
    );
  const asksSample = /拿样|样品|寄样|测品|付费|打样|顺丰/.test(text);
  const asksInspection = /验货|AQL|尾款|QC|质检|第三方|交期|违约|逾期/i.test(
    text
  );
  const asksEvidence = /数据|后台|截图|视频|照片|180|批次|老化|开关|拆解|BOM/i.test(
    text
  );
  const aggressiveTone = /太贵|黑心|骗人|律师|拉黑|差评|投诉|坑|笑死/.test(text);
  const prematureReveal = /底价|最高给|我预算|必须压到|300台以内|同行报价|别家才/.test(
    text
  );
  const givesReturnPromise = /返单|补货|长期|60天|下批|旺季|阶梯/.test(text);
  const asksKey = asksPatent || asksFahrenheit || asksSlot || asksInspection;

  if (aggressiveTone) {
    return {
      tag: "情绪施压",
      intent: "语气偏硬带威胁感，对方容易直接立起防备，选择拖延或者按合同冷处理。",
    };
  }

  if (prematureReveal) {
    return {
      tag: "过早露底",
      intent: "提前暴露了心理预算或底价预期，容易让对方顺着你报出的上限把条件咬死。",
    };
  }

  if (hasIdentity && (asksKey || asksSample)) {
    return {
      tag: "背书推进",
      intent: "先亮明卖家身份降低抄板防备，再切入关键核验或付费拿样，容易拿到对方正面回应。",
    };
  }

  if (asksEvidence) {
    return {
      tag: "证据锁定",
      intent: "用具体批次、后台数据或视频把问题摆在台面上，堵住对方口头推诿的空间。",
    };
  }

  if ((asksPriceOrMoq || asksPatent) && !hasIdentity) {
    return {
      tag: "防备风险",
      intent: "还没交代公司和体量就直接要资质或压价砍起订量，容易让工厂怀疑你在套资料或比价。",
    };
  }

  if (hasIdentity) {
    return {
      tag: "建立信任",
      intent: "主动说明背景和体量，向对方传递正经采购买家的信号，先把戒备降下来。",
    };
  }

  if (asksKey) {
    return {
      tag: "追问核心",
      intent: `直接点出关键风险项，逼对方围绕${mainKeyQ}这类具体条件表态。`,
    };
  }

  if (givesReturnPromise) {
    return {
      tag: "返单换价",
      intent: "用后续返单预期交换眼前的试单门槛或阶梯价，给对方留出松口台阶。",
    };
  }

  if (asksSample) {
    return {
      tag: "拿样探路",
      intent: "主动提出拿样测试，用可控小成本验证产品并建立正式沟通节奏。",
    };
  }

  return {
    tag: "常规试探",
    intent: "平稳接话并试探对方态度，但若没明确追问点或下一步动作，对方容易继续打太极。",
  };
}

export function alignOpeningIntents(
  openingMessages: string[],
  openingIntents?: Array<Partial<MessageIntentDecode> | null | undefined> | null,
  scenario?: IntentScenarioHint
): MessageIntentDecode[] {
  return openingMessages.map((msg, idx) => {
    const raw = openingIntents?.[idx];
    const tag = typeof raw?.tag === "string" ? raw.tag.trim() : "";
    const intent = typeof raw?.intent === "string" ? raw.intent.trim() : "";
    if (tag && intent) {
      return { tag, intent };
    }
    const inferred = inferOpponentSentenceIntent(
      msg,
      scenario,
      scenario?.hiddenTraps?.[idx]
    );
    return {
      tag: tag || inferred.tag,
      intent: intent || inferred.intent,
    };
  });
}

export function getMessageIntentDecode(
  msg: Pick<
    ChatMessage,
    "role" | "content" | "intentTag" | "latentIntent" | "innerMonologue"
  >,
  scenario?: IntentScenarioHint
): MessageIntentDecode {
  const storedIntent = msg.latentIntent?.trim();
  const storedTag = msg.intentTag?.trim();
  if (storedIntent) {
    return {
      tag:
        storedTag ||
        (msg.role === "user"
          ? inferUserSentenceIntent(msg.content, scenario).tag
          : inferOpponentSentenceIntent(msg.content, scenario).tag),
      intent: storedIntent,
    };
  }
  if (msg.role === "opponent" && msg.innerMonologue?.trim()) {
    return {
      tag:
        storedTag || inferOpponentSentenceIntent(msg.content, scenario).tag,
      intent: msg.innerMonologue.trim(),
    };
  }
  if (msg.role === "user") {
    return inferUserSentenceIntent(msg.content, scenario);
  }
  return inferOpponentSentenceIntent(msg.content, scenario);
}
