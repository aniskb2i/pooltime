import { ApiProperty } from "@nestjs/swagger";

export class DeactivateSystemDto {
    @ApiProperty({
        nullable: true,
        description: "true = retrait définitif (statut 'retired'): le meuble disparait de l'exploitation mais reste en base pour l'historique. false/absent = mise hors service réversible."
    })
    retire?: boolean;
    @ApiProperty({
        nullable: true,
        description: "true = désactiver malgré des parties en cours ou une interaction client sur le dispositif. À n'utiliser qu'en connaissance de cause: les cautions Stripe non capturées ne sont pas traitées."
    })
    force?: boolean;
}
