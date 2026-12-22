/** A create or move referenced a parent (`shaftId`, `veinId`) that doesn't exist or is in the Trash. */
export class ParentNotFoundError extends Error {
  constructor(
    readonly parentKind: "shaft" | "vein",
    readonly parentId: string,
  ) {
    super(`No ${parentKind} with id "${parentId}"`);
    this.name = "ParentNotFoundError";
  }
}

/** A restore was refused because the record's parent is itself in the Trash. */
export class ParentInTrashError extends Error {
  constructor(
    readonly parentKind: "shaft" | "vein",
    readonly parentId: string,
  ) {
    super(`Its ${parentKind} "${parentId}" is in the Trash; restore that first`);
    this.name = "ParentInTrashError";
  }
}

/** An Ingot's sources named Nuggets that don't exist or are in the Trash. */
export class SourceNotFoundError extends Error {
  constructor(readonly nuggetIds: string[]) {
    super(`No Nugget with id ${nuggetIds.map((id) => `"${id}"`).join(", ")}`);
    this.name = "SourceNotFoundError";
  }
}

/** A pagination cursor that the server didn't make. */
export class InvalidCursorError extends Error {
  constructor() {
    super("Invalid cursor");
    this.name = "InvalidCursorError";
  }
}
