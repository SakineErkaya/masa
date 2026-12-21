// Tickets into fixed-height columns, oldest top left, read like a page: down, then right.
// Heights are measured on the screen, so this stays pure and knows nothing about the DOM.

export type Block<T> = { key: string; height: number; data: T };
export type Packable<T> = { id: string; blocks: Block<T>[] };
// One ticket's share of a column. A long ticket continues in the next column under a smaller
// "Masa 12, devamı" header (isContinuation).
export type Piece<T> = { id: string; isContinuation: boolean; blocks: Block<T>[] };
export type Sizes = { columnHeight: number; head: number; contHead: number; gap: number };

export function pack<T>(tickets: readonly Packable<T>[], sizes: Sizes): Piece<T>[][] {
  const { columnHeight, head, contHead, gap } = sizes;
  const columns: Piece<T>[][] = [[]];
  let used = 0;
  const room = () => columnHeight - used;
  const newColumn = () => {
    columns.push([]);
    used = 0;
  };

  for (const ticket of tickets) {
    const total = head + ticket.blocks.reduce((sum, block) => sum + block.height, 0);
    const first = ticket.blocks[0]?.height ?? 0;
    // A ticket that fits a column is never cut: it starts the next column instead.
    // A longer one starts here if at least its header and first line fit.
    if (used > 0 && (total <= columnHeight ? total > room() : head + first > room())) newColumn();

    let piece: Piece<T> = { id: ticket.id, isContinuation: false, blocks: [] };
    used += head;
    for (const block of ticket.blocks) {
      // Cut between lines, never inside one; a piece always keeps at least one line
      if (block.height > room() && piece.blocks.length > 0) {
        columns.at(-1)?.push(piece);
        newColumn();
        piece = { id: ticket.id, isContinuation: true, blocks: [] };
        used += contHead;
      }
      piece.blocks.push(block);
      used += block.height;
    }
    columns.at(-1)?.push(piece);
    used += gap;
  }
  return columns.filter((column) => column.length > 0);
}

// How many columns of at least minWidth fit, and how wide each one is
export function columnLayout(width: number, minWidth: number, gap: number) {
  const count = Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
  return { count, width: Math.floor((width - gap * (count - 1)) / count) };
}
