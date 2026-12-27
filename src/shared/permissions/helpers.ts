export interface PermissionCatalogEntry<TCode extends string = string> {
  readonly code: TCode;
  readonly label: string;
}

export interface PermissionCatalogGroup<TCode extends string = string> {
  readonly title: string;
  readonly permissions: readonly PermissionCatalogEntry<TCode>[];
}

export interface SerializedPermissionCatalogGroup<TCode extends string = string> {
  title: string;
  permissions: {
    code: TCode;
    label: string;
    requires: TCode[];
  }[];
}

export function createPermissionHelpers<TCode extends string>(
  catalog: readonly PermissionCatalogGroup<TCode>[],
  codes: readonly [TCode, ...TCode[]],
  crossResourceDependencies: Readonly<Record<string, readonly TCode[]>>,
) {
  const codeSet: ReadonlySet<string> = new Set(codes);

  function getDirectRequirements(code: string): TCode[] {
    const dot = code.lastIndexOf(".");
    const resource = dot >= 0 ? code.slice(0, dot) : "";
    const action = dot >= 0 ? code.slice(dot + 1) : "";
    const implied = resource && action !== "view" ? [`${resource}.view`] : [];
    const all = [...implied, ...(crossResourceDependencies[code] ?? [])];
    return [...new Set(all)].filter((c) => codeSet.has(c)) as TCode[];
  }

  function expand(granted: readonly string[]): TCode[] {
    const result = new Set<string>();
    const queue = [...granted];
    while (queue.length > 0) {
      const code = queue.pop()!;
      if (result.has(code) || !codeSet.has(code)) continue;
      result.add(code);
      queue.push(...getDirectRequirements(code));
    }
    return [...result] as TCode[];
  }

  function serializeCatalog(): SerializedPermissionCatalogGroup<TCode>[] {
    return catalog.map((group) => ({
      title: group.title,
      permissions: group.permissions.map((p) => ({
        code: p.code,
        label: p.label,
        requires: getDirectRequirements(p.code),
      })),
    }));
  }

  return { getDirectRequirements, expand, serializeCatalog, codeSet };
}
