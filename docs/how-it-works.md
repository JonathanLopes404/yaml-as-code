---
title: How it works
description: The state folder, the merge of your edits and moved files.
order: 5
---

# How it works

## The state

`.yac/state.json` records the files each manifest generated, and `.yac/base/`
keeps each one as it was written. **Commit both.** Without them yac cannot tell
your edits from its own output.

## What happens to each file

yac compares three versions: the file on disk, the one it wrote last time (the
base) and the one it would write now.

| Situation | Result |
|---|---|
| No file on disk | created |
| You did not edit it | updated |
| The manifest does not change it | your edits stay |
| Both changed | three-way merge (`git merge-file`) |
| The file exists and yac never wrote it | refused, unless `--force` |

When your edit and the manifest change the same lines, the file gets conflict
markers. Resolve them: `sync` refuses to run until no marker is left.

## Moved files

When the [path of a template](templates.md) changes, the file moves and takes
your edits with it. Imports you wrote by hand are not updated. If the base copy
is missing, the old file is left where it is and reported.

## Removed manifests

The files of a removed manifest are deleted. A file you edited is kept and
reported, unless you use `--force`.
