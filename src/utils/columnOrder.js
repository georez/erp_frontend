/**
 * The order to show a grid's columns in, by their ids: the order the user left them in, with each column that wasn't
 * there then (a later phase's column, columns shown once the document is loaded) put right after the column it follows
 * in the designed order, or first when it follows none of the others; columns gone since are left out. Without an
 * order of the user's, the designed one.
 *
 * @param {string[]} designedIds    the columns' ids as the form lists them
 * @param {string[]|null} userOrder the ids in the order the user last left them, or null when they haven't moved any
 * @returns {string[]} designedIds, rearranged
 */
export function arrangedOrder(designedIds, userOrder) {
  if (!userOrder) {
    return designedIds;
  }
  const arranged = userOrder.filter((id) => designedIds.includes(id));
  designedIds.forEach((id, index) => {
    if (arranged.includes(id)) {
      return;
    }
    const follows = designedIds.slice(0, index).reverse().find((before) => arranged.includes(before));
    arranged.splice(follows == null ? 0 : arranged.indexOf(follows) + 1, 0, id);
  });
  return arranged;
}
