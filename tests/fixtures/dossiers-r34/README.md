# Dossier fixtures R34

`synthetic-declaration.json` is invented transport data. The supplied source body and the claim linking CID 4038 to a candidate passcode exist only to exercise validation. No live source, identity, availability, format pool or competitive claim follows from it.

`retained-five-cid-unresolved.json` derives five CID/product-printing-code observations from `evidence/revision34/research/speed-five-card-followup/ledger.json` (manifest SHA-256 `975a4677756a68b6a24bc93c4eb67aac46ebb38bd53c5868bc0601dd8994d228`). It retains the original retrieval timestamps, document digests and printing line references. Source bodies are deliberately absent from this transport fixture, so their claimed digests cannot be rechecked by importing it. Technical passcodes are candidates from the historical five-card crosswalk; all selections, regions and platforms remain null. Product date is no assertion of legal availability.

Tests never fetch source URLs or turn these declarations into an active pool, restriction list, certified identity or closed C29 criterion.
