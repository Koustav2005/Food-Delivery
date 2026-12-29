// Decides veg or non-veg from a dish name. When the rules cannot tell, or they
// disagree, the answer is null and the restaurant is asked. In India egg counts
// as non-veg.
const MEAT = /\b(chicken|mutton|lamb|fish|prawns?|shrimp|egg|anda|omelette|keema|crab|pork|beef|bacon|ham|pepperoni|murgh|gosht|non[- ]?veg)\b/i
// Words that claim the whole dish is meat-free, so meat beside them is a clash.
const CLAIMS_VEG = /\b(veg|vegetable|vegetarian|paneer|soya|tofu|mock|plant[- ]based)\b/i
const USUALLY_VEG = /\b(dal|aloo|gobi|mushroom|chana|chole|rajma|palak|bhindi|baingan|matar|corn|naan|roti|paratha|kulcha|bhatura|puri|dosa|idli|vada|uttapam|sambar|poha|raita|curd|dahi|lassi|shake|coffee|chai|tea|juice|soda|water|kulfi|gulab|jamun|jalebi|rasgulla|rasmalai|halwa|kheer|falooda|brownie|jeera)\b/i

/** { isVeg: true | false | null, question } */
function vegOrNot(name) {
  const text = name.replace(/egg[- ]?less/gi, ' ').replace(/non[- ]veg/gi, 'nonveg')
  const meat = MEAT.test(text) || /nonveg/i.test(text)
  const claims = CLAIMS_VEG.test(text)
  if (meat && claims) return { isVeg: null, question: 'The name suggests both veg and non-veg. Which is it?' }
  if (meat) return { isVeg: false, question: '' }
  if (claims || USUALLY_VEG.test(text)) return { isVeg: true, question: '' }
  return { isVeg: null, question: 'The name doesn’t say. Is this veg or non-veg?' }
}

module.exports = { vegOrNot }
