import { mkdir, writeFile } from "fs/promises";

import openapi from "../openapi.json" assert { type: 'json' };

const targetDirectory = "src/lib/spotify/model";

async function generateSpotifyClient() {
  console.log("\nLaunched generate-spotify-client script");
  console.log('Generating Spotify client from OpenApi spec file...\n')
  await mkdir(targetDirectory, { recursive: true }); // Generate target directory

  const schemas = openapi.components.schemas;
  const typesToGenerate = Object.keys(schemas);

  for (const typeName of typesToGenerate) {
    const typeSchema = schemas[typeName];
    await generateType(typeName, typeSchema);
  }
}

async function generateType(typeName, typeSchema) {
  console.log(`Generating type ${typeName}...`);
  const generatedCode = getGeneratedCode(typeName, typeSchema);
  await writeFile(`${targetDirectory}/${typeName}.ts`, generatedCode);
}

function refToTypeName(ref) {
  return ref.split("/").pop(); // "#/components/schemas/Key" -> "Key"
}


function getGeneratedCode(typeName, typeSchema) {
  const imports = new Set();

  const generatedType = getGeneratedType(typeSchema, imports);

  imports.delete(typeName);

  const importLines = [...imports]
    .sort()
    .map((t) => `import { ${t} } from "./${t}";`)
    .join("\n");

  return `${importLines ? importLines + "\n\n" : ""}export type ${typeName} = ${generatedType};\n`;
}

function getGeneratedType(typeSchema, imports) {

  if (!typeSchema) return "any";

  if (typeSchema.$ref) {
    const refType = refToTypeName(typeSchema.$ref);
    imports.add(refType);
    return refType;
  }
  if (Array.isArray(typeSchema.allOf)) {
    return typeSchema.allOf
      .map((s) => getGeneratedType(s, imports))
      .join(" & ");
  }
  
  if (Array.isArray(typeSchema.oneOf)) {
    return typeSchema.oneOf.map((s) => getGeneratedType(s, imports)).join(" | ");
  }
  
  if (Array.isArray(typeSchema.anyOf)) {
    return typeSchema.anyOf.map((s) => getGeneratedType(s, imports)).join(" | ");
  }

  if (Array.isArray(typeSchema.enum)) {
    return typeSchema.enum.map((v) => (typeof v === "string" ? JSON.stringify(v):String(v))).join(" | ");
  }


  const schemaType = typeSchema.type;

  // TO DO: Generate typescript code from schema
  switch (schemaType) {
    case "number": return "number"
    case "integer": return "number"
    case "string": return "string"
    case "boolean": return "boolean"
    case "array": {
      const itemType = getGeneratedType(typeSchema.items, imports);
      const needsParens = itemType.includes(" | ");
      return needsParens ? `(${itemType})[]` : `${itemType}[]`;
    }
    case "object": {
      if (typeSchema.additionalProperties) {
        const valueType =
          typeSchema.additionalProperties === true
            ? "any"
            : getGeneratedType(typeSchema.additionalProperties, imports);
        return `Record<string, ${valueType}>`;
      }
          if (!typeSchema.properties) return "Record<string, any>";
    
      const required = new Set(typeSchema.required ?? []);
      const lines = Object.entries(typeSchema.properties).map(([propName, propSchema]) => {
        const optional = required.has(propName) ? "" : "?";
        const propType = getGeneratedType(propSchema, imports);
        return `  ${propName}${optional}: ${propType};`;
      });
    
      return `{\n${lines.join("\n")}\n}`;
    }
    default:
      return "any";
  }
}

await generateSpotifyClient();