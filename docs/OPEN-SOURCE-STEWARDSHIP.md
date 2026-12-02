# Open-source stewardship and publication

This is a maintainer checklist, not a record of completed legal filings or board decisions.

## Release and attribution

- [ ] Verify the scope of the release and all applicable third-party licenses, notices, and contributor rights.
- [ ] Preserve LICENSE, NOTICE, and attribution records in source releases and applicable distributions.
- [ ] Use SPDX-License-Identifier: Apache-2.0 for files verified to be Apache-licensed; retain existing copyright notices and add owner-specific notices only where verified. Do not bulk-assign ownership.
- [ ] Publish a versioned canonical architecture specification and tag the corresponding implementation.
- [ ] Maintain accurate citation metadata; archive a reviewed release with Zenodo or another persistent research archive and add the verified DOI to CITATION.cff.
- [ ] Publish a technical paper with accurate individual authorship, evidence, and reproducible examples. Link it from the repository when publicly available.

## Governance and IP review

- [ ] Verify employee and contractor IP agreements and existing contributor rights.
- [ ] Confirm license scope for specifications, documentation, illustrations, datasets and other separately sourced assets. Preserve any applicable distinct license; do not assume third-party assets are Apache-licensed.
- [ ] Review potential patent implications before further disclosure with counsel.
- [ ] Conduct trademark clearance and evaluate registration of the project name and official identity; do not use registered-mark claims unless verified.
- [ ] Evaluate registration of eligible copyrightable works.
- [ ] Record named maintainers, configure protected main, require reviews and checks, and enforce the existing DCO policy.
- [ ] Obtain formal review and adoption of the proposed [Open Source Charter](../OPEN_SOURCE_CHARTER.md).
- [ ] Establish public archival and stewardship succession arrangements.

## Public and proprietary boundary

The public ic3o project includes the released open-source framework and its designated specification and reference implementation. Separately developed proprietary intelligence and commercial services are outside the public project's license unless explicitly released under it. Keep their source, build artifacts, access controls, dependency records and contribution policies separate. Audit public releases for accidental publication.

Apache-2.0 permits commercial adoption and proprietary downstream changes. No stewardship policy can retroactively take away lawful permissions or impose additional restrictions on the existing license. A future license change requires review of the complete rights and dependency chain.

See [LICENSE](../LICENSE), [NOTICE](../NOTICE), [AUTHORS.md](../AUTHORS.md), [TRADEMARKS.md](../TRADEMARKS.md), and [GOVERNANCE.md](../GOVERNANCE.md).

## Release audit tooling

Use the [release audit](RELEASE-AUDIT.md) to generate a commit-specific inventory and review attestation before publication. Automated success is not legal clearance.
