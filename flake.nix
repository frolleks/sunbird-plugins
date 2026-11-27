{
  description = "Dev shell with Bun and Node.js LTS";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f:
        nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs:
        let
          # Node 26 is the Active LTS line. `pkgs.nodejs` in nixpkgs still
          # points to nodejs_24 (Maintenance LTS), so pin the version explicitly.
          nodejs = pkgs.nodejs_26;
        in
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.bun
              nodejs
            ];

            shellHook = ''
              echo "bun  $(bun --version)"
              echo "node $(node --version)"
            '';
          };
        });

      formatter = forAllSystems (pkgs: pkgs.nixfmt-rfc-style);
    };
}
