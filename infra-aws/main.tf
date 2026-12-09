terraform {
  required_version = ">= 1.7.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Organization = "MeruguGlobal"
      Product      = "AURA-HMS"
      Environment  = var.environment
      ManagedBy    = "Terraform"
    }
  }
}

# 1. VPC & Networking (ap-south-1 Mumbai for Indian healthcare data residency)
resource "aws_vpc" "main" {
  cidr_block           = "10.20.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags                 = { Name = "merugu-hms-${var.environment}-vpc" }
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id
}

resource "aws_subnet" "public_a" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.20.1.0/24"
  availability_zone       = "${var.aws_region}a"
  map_public_ip_on_launch = true
}

resource "aws_subnet" "public_b" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.20.2.0/24"
  availability_zone       = "${var.aws_region}b"
  map_public_ip_on_launch = true
}

resource "aws_subnet" "private_db_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.20.11.0/24"
  availability_zone = "${var.aws_region}a"
}

resource "aws_subnet" "private_db_b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.20.12.0/24"
  availability_zone = "${var.aws_region}b"
}

# 2. Encrypted S3 Bucket for Clinical Documents & Reports
resource "aws_s3_bucket" "clinical_docs" {
  bucket = "merugu-hms-docs-${var.environment}-${var.account_suffix}"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "clinical_docs" {
  bucket = aws_s3_bucket.clinical_docs.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "clinical_docs" {
  bucket                  = aws_s3_bucket.clinical_docs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# 3. Managed PostgreSQL 16 RDS Instance (Private Subnets, Encrypted, Multi-AZ in Prod)
resource "aws_db_subnet_group" "postgres" {
  name       = "merugu-hms-db-${var.environment}"
  subnet_ids = [aws_subnet.private_db_a.id, aws_subnet.private_db_b.id]
}

resource "aws_security_group" "rds_sg" {
  name   = "merugu-hms-rds-${var.environment}"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ecs_sg.id]
  }
}

resource "aws_db_instance" "postgres" {
  identifier             = "merugu-hms-pg-${var.environment}"
  engine                 = "postgres"
  engine_version         = "16.6"
  instance_class         = var.db_instance_class
  allocated_storage      = 50
  max_allocated_storage  = 250
  storage_encrypted      = true
  db_name                = "merugu_hms"
  username               = "merugu_admin"
  password               = var.db_password
  db_subnet_group_name   = aws_db_subnet_group.postgres.name
  vpc_security_group_ids = [aws_security_group.rds_sg.id]
  multi_az               = var.environment == "prod"
  backup_retention_period = 14
  publicly_accessible    = false
  skip_final_snapshot    = var.environment != "prod"
}

# 4. ECR Repositories + ECS Fargate Cluster (Kotlin Backend & Next.js Web)
resource "aws_ecr_repository" "backend" {
  name                 = "merugu-hms-backend"
  image_tag_mutability = "MUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecr_repository" "web" {
  name                 = "merugu-hms-web"
  image_tag_mutability = "MUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecs_cluster" "main" {
  name = "merugu-hms-${var.environment}"
  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_security_group" "ecs_sg" {
  name   = "merugu-hms-ecs-${var.environment}"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["10.20.0.0/16"]
  }
  ingress {
    from_port   = 3000
    to_port     = 3000
    protocol    = "tcp"
    cidr_blocks = ["10.20.0.0/16"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# 5. CloudFront CDN Distribution (Frontend + Static Assets)
resource "aws_s3_bucket" "web_assets" {
  bucket = "merugu-hms-assets-${var.environment}-${var.account_suffix}"
}

resource "aws_cloudfront_origin_access_control" "assets_oac" {
  name                              = "merugu-hms-assets-oac-${var.environment}"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "cdn" {
  enabled             = true
  default_root_object = "index.html"

  origin {
    domain_name              = aws_s3_bucket.web_assets.bucket_regional_domain_name
    origin_id                = "s3-web-assets"
    origin_access_control_id = aws_cloudfront_origin_access_control.assets_oac.id
  }

  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "s3-web-assets"
    viewer_protocol_policy = "redirect-to-https"
    forwarded_values {
      query_string = false
      cookies { forward = "none" }
    }
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
