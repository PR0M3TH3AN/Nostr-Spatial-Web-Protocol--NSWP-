/** The true length of a kind's leaf, in centimetres: the blade of a simple leaf, the whole of a divided one. */
const lengths:Record<string,number>={
  "English Oak":11,"Sessile Oak":12,"Silver Birch":6,"Sugar Maple":12,"Red Maple":10,"Indian Banyan":15,"American Basswood":14,"American Elm":11,
  "European Beech":8,"White Oak":17,"Weeping Willow":12,
};
export const leafLength=(species:string)=>(lengths[species]??11)/100;
