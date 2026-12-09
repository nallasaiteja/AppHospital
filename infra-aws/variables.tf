variable "aws_region" {
  description = "AWS region (ap-south-1 Mumbai for Indian healthcare data residency)"
  type        = string
  default     = "ap-south-1"
}

variable "environment" {
  type    = string
  default = "staging"
}

variable "account_suffix" {
  description = "Unique lowercase suffix for globally unique S3 bucket names"
  type        = string
  default     = "merugu01"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.medium"
}

variable "db_password" {
  type      = string
  sensitive = true
}
